package dev.castflow
import android.app.*
import android.content.*
import android.media.projection.*
import android.os.*
import android.widget.*
import okhttp3.*
import org.json.JSONObject
import org.webrtc.*

class Main:Activity(){
 private lateinit var address:EditText
 private lateinit var code:EditText
 override fun onCreate(b:Bundle?){
  super.onCreate(b)
  if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)!=android.content.pm.PackageManager.PERMISSION_GRANTED)requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS),2)
  val panel=LinearLayout(this).apply{orientation=1;setPadding(50,110,50,40)}
  panel.setBackgroundColor(0xff0b1014.toInt())
  setContentView(ScrollView(this).apply{setBackgroundColor(0xff0b1014.toInt());addView(panel)})
  panel.addView(TextView(this).apply{text="CastFlow";textSize=32f;setTextColor(0xff53e6cc.toInt())})
  panel.addView(TextView(this).apply{text="Screen sharing  •  Android";textSize=16f;setPadding(0,10,0,50)})
  panel.addView(TextView(this).apply{text="Open the HTTPS receiver on your PC. Enter its trusted HTTPS address and the six digits shown on screen.";textSize=16f;setPadding(0,0,0,30)})
  address=EditText(this).apply{hint="https://receiver:4173";inputType=17;setSingleLine(true)}
  code=EditText(this).apply{hint="Pairing code";inputType=2}
  panel.addView(address);panel.addView(code)
  fun button(label:String,action:()->Unit){panel.addView(Button(this).apply{text=label;isAllCaps=false;setTextColor(if(label=="Stop")0xffff9999.toInt() else 0xff51edce.toInt());setOnClickListener{action()}})}
  button("Share screen"){
   if(address.text.startsWith("https://")&&code.length()==6)
    startActivityForResult(getSystemService(MediaProjectionManager::class.java)!!.createScreenCaptureIntent(),1)
   else Toast.makeText(this,"Enter HTTPS address and six digits",Toast.LENGTH_SHORT).show()
  }
  button("Pause / Resume"){Cast.active?.toggle()}
  button("Stop"){stopService(Intent(this,Cast::class.java))}
 }
 override fun onActivityResult(r:Int,result:Int,data:Intent?){
  super.onActivityResult(r,result,data)
  if(result==RESULT_OK&&data!=null&&Cast.active==null){
  val service=Intent(this,Cast::class.java)
   .putExtra("token",data).putExtra("url",address.text.toString()).putExtra("code",code.text.toString())
  if(Build.VERSION.SDK_INT>=26)startForegroundService(service) else startService(service)
  }
 }
}
open class SDP:SdpObserver{
 override fun onCreateSuccess(s:SessionDescription){}
 override fun onSetSuccess(){}
 override fun onCreateFailure(e:String){Cast.active?.stopSelf()}
 override fun onSetFailure(e:String){Cast.active?.stopSelf()}
}
class Cast:Service(){
 companion object { @Volatile var active:Cast?=null; @Volatile var initialized=false }
 private var socket:WebSocket?=null
 private var pc:PeerConnection?=null
 private var capture:ScreenCapturerAndroid?=null
 private var track:VideoTrack?=null
 private var factory:PeerConnectionFactory?=null
 private var helper:SurfaceTextureHelper?=null
 private var source:VideoSource?=null
 private var egl:EglBase?=null
 private var size=720
 private var fps=30
 private var retries=0
 private var ticket=""
 private var attempt=0
 private val client=OkHttpClient.Builder().connectTimeout(4,java.util.concurrent.TimeUnit.SECONDS).pingInterval(8,java.util.concurrent.TimeUnit.SECONDS).build()
 private fun reconnectMedia(){
  if(pc?.signalingState()!=PeerConnection.SignalingState.STABLE)return
  if(retries++>=3)stopSelf()
  else pc?.createOffer(object:SDP(){override fun onCreateSuccess(desc:SessionDescription){pc?.setLocalDescription(SDP(),desc)}},
   MediaConstraints().apply{mandatory.add(MediaConstraints.KeyValuePair("IceRestart","true"))})
 }
 private fun status(text:String){Toast.makeText(this,text,Toast.LENGTH_SHORT).show()}

 override fun onBind(i:Intent?)=null
 fun toggle(){track?.let{val enabled=!it.enabled();it.setEnabled(enabled);send(if(enabled)"resume" else "pause")}}
 fun send(type:String,sdp:String=""){socket?.send(JSONObject().put("type",type).put("sdp",sdp).toString())}
 override fun onStartCommand(i:Intent,flags:Int,id:Int):Int{
  active=this
  if(Build.VERSION.SDK_INT>=26)getSystemService(NotificationManager::class.java)!!.createNotificationChannel(NotificationChannel("cast","Casting",2))
  val notice=if(Build.VERSION.SDK_INT>=26)Notification.Builder(this,"cast") else Notification.Builder(this)
  startForeground(1,notice.setSmallIcon(android.R.drawable.ic_menu_share)
   .setContentTitle("CastFlow • Screen sharing").setOngoing(true).addAction(android.R.drawable.ic_delete,"Stop",
   PendingIntent.getService(this,1,Intent(this,Cast::class.java).setAction("stop"),PendingIntent.FLAG_IMMUTABLE)).build())
  if(i.action=="stop"){stopSelf();return START_NOT_STICKY}
  val req=runCatching{Request.Builder().url(i.getStringExtra("url")!!).build()}.getOrNull()
  if(req==null){stopSelf();return START_NOT_STICKY}
  fun connect(){
  socket=client.newWebSocket(req,object:WebSocketListener(){
   override fun onOpen(w:WebSocket,r:Response){
    if(ticket.isEmpty())w.send(JSONObject().put("browser",true).put("type","join").put("name",Build.MODEL).put("code",i.getStringExtra("code")).toString())
    else w.send(JSONObject().put("type","restore").put("token",ticket).toString())
   }
   override fun onFailure(w:WebSocket,t:Throwable,r:Response?){
    Handler(mainLooper).post{
     if(active===this@Cast && socket===w){
      if(ticket.isEmpty()||attempt>=5){
       status("Connection lost. Check the address and HTTPS certificate.")
       stopSelf()
      }else{
       status("Reconnecting…")
       attempt++
       Handler(mainLooper).postDelayed({if(active===this@Cast && socket===w)connect()},attempt*600L)
      }
     }
    }
   }
   override fun onClosing(w:WebSocket,c:Int,r:String){stopSelf()}
   override fun onMessage(w:WebSocket,text:String){
    Handler(mainLooper).post{
     if(active===this@Cast)runCatching{
      val m=JSONObject(text)
      when(m.getString("type")){
       "ticket"->ticket=m.getString("token")
       "recovering"->status("Waiting for receiver…")
       "restored"->{attempt=0;status("Reconnected");reconnectMedia()}
       "invalid"->{status("Invalid or expired code");stopSelf()}
       "accept"->{
        val tok=i.getParcelableExtra<Intent>("token")
        if(tok==null){status("Screen capture permission was lost. Share again.");stopSelf()}
        else start(tok,m.optString("profile"))
       }
       "answer"->pc?.setRemoteDescription(SDP(),SessionDescription(SessionDescription.Type.ANSWER,m.optString("sdp")))
       "pause"->track?.setEnabled(false)
       "resume"->track?.setEnabled(true)
       "ice"->{
        if(m.has("candidate")&&!m.isNull("candidate")){
         val cand=IceCandidate(m.optString("sdpMid",null),m.optInt("sdpMLineIndex",0),m.getString("candidate"))
         pc?.addIceCandidate(cand)
        }
       }
       "trusted","ticket","recovering","restored","invalid","stats","bridge"->Unit
       else->status("Ignoring unknown receiver message: "+m.optString("type"))
      }
     }.onFailure{status("Protocol error: "+it.message)}
    }
   }
  })
  }
  connect()
  return START_NOT_STICKY
 }
 private fun dimensions():Pair<Int,Int>{
  val d=resources.displayMetrics
  val k=minOf(1.0,size.toDouble()/minOf(d.widthPixels,d.heightPixels),size*16.0/9/maxOf(d.widthPixels,d.heightPixels))
  return Pair((d.widthPixels*k/2).toInt()*2,(d.heightPixels*k/2).toInt()*2)
 }
 override fun onConfigurationChanged(c:android.content.res.Configuration){
  super.onConfigurationChanged(c)
  val (w,h)=dimensions();source?.adaptOutputFormat(w,h,fps);capture?.changeCaptureFormat(w,h,fps)
 }
 fun start(token:Intent,profile:String){
  size=when(profile){
   "Lite","Low data"->540
   "Battery","Eco","Presentation"->720
   else->if(Build.VERSION.SDK_INT<29)720 else 1080
  }
  fps=when(profile){
   "Lite"->24
   "Battery","Eco","Low data"->30
   else->if(Build.VERSION.SDK_INT<29)30 else 60
  }
  if(!initialized){
   PeerConnectionFactory.initialize(PeerConnectionFactory.InitializationOptions.builder(this).createInitializationOptions())
   initialized=true
  }
  val ctx=EglBase.create().also{egl=it}.eglBaseContext
  val f=PeerConnectionFactory.builder().setVideoEncoderFactory(DefaultVideoEncoderFactory(ctx,true,true)).setVideoDecoderFactory(DefaultVideoDecoderFactory(ctx)).createPeerConnectionFactory()
  factory=f
  val p=f.createPeerConnection(PeerConnection.RTCConfiguration(emptyList()),object:PeerConnection.Observer{
   override fun onIceGatheringChange(s:PeerConnection.IceGatheringState){if(s==PeerConnection.IceGatheringState.COMPLETE)pc?.localDescription?.let{send("offer",it.description)}}
   override fun onIceConnectionChange(s:PeerConnection.IceConnectionState){Handler(mainLooper).post {
     if(active===this@Cast && s==PeerConnection.IceConnectionState.FAILED){
      reconnectMedia()
     } else if(s==PeerConnection.IceConnectionState.CONNECTED) retries=0
    }}
   override fun onSignalingChange(s:PeerConnection.SignalingState){}
   override fun onIceConnectionReceivingChange(b:Boolean){}
   override fun onIceCandidate(c:IceCandidate){}
   override fun onIceCandidatesRemoved(c:Array<IceCandidate>){}
   override fun onAddStream(s:MediaStream){}
   override fun onRemoveStream(s:MediaStream){}
   override fun onDataChannel(d:DataChannel){}
   override fun onRenegotiationNeeded(){}
  })!!
  pc=p
  val video=f.createVideoSource(true);source=video
  val cap=ScreenCapturerAndroid(token,object:MediaProjection.Callback(){override fun onStop(){stopSelf()}})
  capture=cap;helper=SurfaceTextureHelper.create("Screen",ctx)
  cap.initialize(helper,this,video.capturerObserver)
  val (w,h)=dimensions();video.adaptOutputFormat(w,h,fps);cap.startCapture(w,h,fps)
  val v=f.createVideoTrack("screen",video);track=v;p.addTrack(v,listOf("cast"))
  p.createOffer(object:SDP(){override fun onCreateSuccess(s:SessionDescription){p.setLocalDescription(SDP(),s)}},MediaConstraints())
 }
 override fun onDestroy(){
  active=null
  listOf<() -> Unit>({socket?.close(1000,"stop")},{capture?.stopCapture()},{capture?.dispose()},
   {pc?.dispose()},{track?.dispose()},{source?.dispose()},{helper?.dispose()},
   {factory?.dispose()},{egl?.release()}).forEach{runCatching{it()}}
  super.onDestroy()
 }
}

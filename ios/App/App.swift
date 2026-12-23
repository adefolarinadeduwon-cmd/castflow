import SwiftUI
import ReplayKit

struct PickerView: UIViewRepresentable {
    func makeUIView(context: Context) -> RPSystemBroadcastPickerView {
        let picker = RPSystemBroadcastPickerView()
        picker.preferredExtension = "dev.castflow.sender.Broadcast"
        picker.showsMicrophoneButton = false
        return picker
    }
    func updateUIView(_ view: RPSystemBroadcastPickerView, context: Context) {}
}

@main struct CastFlowApp: App {
    @AppStorage("host", store: UserDefaults(suiteName:"group.dev.castflow.sender")) var host = ""
    @State var code = ""
    @State var ready = false
    var body: some Scene {
        WindowGroup {
            Form {
                Text("CastFlow").font(.largeTitle.bold()).foregroundColor(.mint)
                TextField("https://receiver:4173", text:$host).textInputAutocapitalization(.never).keyboardType(.URL)
                TextField("Pairing code", text:$code).keyboardType(.numberPad)
                Button("Prepare broadcast") {
                    UserDefaults(suiteName:"group.dev.castflow.sender")?.set(code, forKey:"code")
                    ready = true
                }.disabled(!host.hasPrefix("https://") || code.count != 6)
                if ready {
                    Text("Start the broadcast below and approve it on the receiver. Stop from Control Center.")
                    PickerView().frame(width:60,height:60)
                }
            }.onChange(of: host) { _ in ready = false }.onChange(of: code) { _ in ready = false }
        }
    }
}

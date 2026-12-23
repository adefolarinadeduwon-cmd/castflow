/*
 * Decompiled with CFR 0.152.
 * 
 * Could not load the following classes:
 *  android.net.http.X509TrustManagerExtensions
 *  androidx.annotation.Nullable
 */
package org.webrtc;

import android.net.http.X509TrustManagerExtensions;
import androidx.annotation.Nullable;
import java.io.ByteArrayInputStream;
import java.security.KeyStore;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;
import org.webrtc.CalledByNative;
import org.webrtc.Logging;

final class PlatformCertificateVerifier {
    private static final String TAG = "PlatformCertificateVerifier";
    @Nullable
    private static X509TrustManagerExtensions trustManager;
    @Nullable
    private static CertificateFactory certificateFactory;
    private static boolean initialized;

    private PlatformCertificateVerifier() {
    }

    private static synchronized boolean initialize() {
        if (initialized) {
            return trustManager != null && certificateFactory != null;
        }
        initialized = true;
        try {
            TrustManagerFactory factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
            factory.init((KeyStore)null);
            for (TrustManager candidate : factory.getTrustManagers()) {
                if (!(candidate instanceof X509TrustManager)) continue;
                trustManager = new X509TrustManagerExtensions((X509TrustManager)candidate);
                break;
            }
            certificateFactory = CertificateFactory.getInstance("X.509");
        }
        catch (Exception e) {
            Logging.e(TAG, "Could not reach the platform trust store", e);
            trustManager = null;
            certificateFactory = null;
        }
        return trustManager != null && certificateFactory != null;
    }

    @CalledByNative
    static boolean verifyServerChain(byte[][] derChain, String hostname) {
        if (derChain == null || derChain.length == 0 || !PlatformCertificateVerifier.initialize()) {
            return false;
        }
        X509TrustManagerExtensions manager = trustManager;
        CertificateFactory factory = certificateFactory;
        if (manager == null || factory == null) {
            return false;
        }
        return PlatformCertificateVerifier.verifyServerChain(derChain, hostname, manager, factory);
    }

    static boolean verifyServerChain(byte[][] derChain, @Nullable String hostname, X509TrustManagerExtensions manager, CertificateFactory factory) {
        if (derChain == null || derChain.length == 0) {
            return false;
        }
        try {
            X509Certificate[] chain;
            ArrayList<X509Certificate> parsed = new ArrayList<X509Certificate>(derChain.length);
            for (byte[] der : derChain) {
                parsed.add((X509Certificate)factory.generateCertificate(new ByteArrayInputStream(der)));
            }
            String authType = (chain = parsed.toArray(new X509Certificate[0]))[0].getPublicKey().getAlgorithm();
            manager.checkServerTrusted(chain, authType == null ? "RSA" : authType, hostname == null || hostname.isEmpty() ? null : hostname);
            return true;
        }
        catch (Exception e) {
            Logging.d(TAG, "Peer certificate chain was rejected by the platform trust store: " + String.valueOf(e));
            return false;
        }
    }
}


import Foundation
import CoreLocation
import Capacitor
import UIKit

@objc(HuntGpsPlugin)
public final class HuntGpsPlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate, URLSessionTaskDelegate {
    public let identifier = "HuntGpsPlugin"
    public let jsName = "HuntGps"
    public let pluginMethods: [CAPPluginMethod] = [
        .init(name: "start", returnType: CAPPluginReturnPromise),
        .init(name: "stop", returnType: CAPPluginReturnPromise),
        .init(name: "status", returnType: CAPPluginReturnPromise)
    ]

    private struct Share {
        let token: String
        let endpoint: URL
        let key: String
        let expiresAt: Double
    }

    private static let endpoint = "https://asvbfhbmegmeuvvtgvor.supabase.co/functions/v1/hunt-code"
    private static let key = "sb_publishable_GePSWnsWvbopoIXayzQwJQ_LKSxd_LW"
    private let manager = CLLocationManager()
    private var share: Share?
    private var pendingStart: CAPPluginCall?
    private var active = false
    private var stopping = false
    private var inFlight = false
    private var sendStop = false
    private var stopCalls: [CAPPluginCall] = []
    private var lastAttempt: Double = 0
    private var startedAt: Double = 0
    private var sentAt: Double = 0
    private var expiryTimer: Timer?
    private lazy var client: URLSession = {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.urlCache = nil
        cfg.httpCookieStorage = nil
        cfg.urlCredentialStorage = nil
        cfg.timeoutIntervalForRequest = 10
        cfg.timeoutIntervalForResource = 10
        cfg.waitsForConnectivity = false
        return URLSession(configuration: cfg, delegate: self, delegateQueue: .main)
    }()

    private var now: Double { Date().timeIntervalSince1970 * 1000 }

    public override func load() {
        manager.delegate = self
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.pausesLocationUpdatesAutomatically = false
        manager.showsBackgroundLocationIndicator = true
    }

    @objc public func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.share == nil, !self.stopping else { call.reject("gps_busy"); return }
            guard UIApplication.shared.applicationState == .active else { call.reject("gps_not_foreground"); return }
            guard let token = call.getString("token"), token.utf8.count < 200,
                  call.getString("endpoint") == Self.endpoint, call.getString("key") == Self.key,
                  let endpoint = URL(string: Self.endpoint),
                  let expiryNumber = call.options["expiresAt"] as? NSNumber, expiryNumber.doubleValue.isFinite else {
                call.reject("invalid_request"); return
            }
            let parts = token.split(separator: ".", omittingEmptySubsequences: false)
            guard parts.count == 5, parts[0] == "v2", let tokenSeconds = Double(parts[2]),
                  tokenSeconds.isFinite else { call.reject("gps_unavailable"); return }
            let expiresAt = min(expiryNumber.doubleValue, tokenSeconds * 1000)
            guard expiresAt > self.now else { call.reject("guest_expired"); return }
            self.share = Share(token: token, endpoint: endpoint, key: Self.key, expiresAt: expiresAt)
            self.pendingStart = call
            self.lastAttempt = 0
            self.sentAt = 0
            self.expiryTimer = Timer.scheduledTimer(withTimeInterval: (expiresAt - self.now) / 1000, repeats: false) { [weak self] _ in
                self?.finish(notifyServer: false, startError: "guest_expired")
            }
            if self.manager.authorizationStatus == .notDetermined {
                self.manager.requestWhenInUseAuthorization()
            } else {
                self.handleAuthorization()
            }
        }
    }

    @objc public func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.stopCalls.append(call)
            self.finish(notifyServer: self.lastAttempt > 0, startError: "gps_stopped")
        }
    }

    @objc public func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let share = self.share, share.expiresAt <= self.now {
                self.finish(notifyServer: false, startError: "guest_expired")
            }
            call.resolve(self.snapshot())
        }
    }

    private func snapshot() -> [String: Any] { ["active": active, "sentAt": sentAt] }

    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        handleAuthorization()
    }

    private func handleAuthorization() {
        guard let share = share, !stopping else { return }
        guard share.expiresAt > now else { finish(notifyServer: false, startError: "guest_expired"); return }
        switch manager.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways:
            guard !active else { return }
            manager.allowsBackgroundLocationUpdates = true
            startedAt = now
            active = true
            manager.startUpdatingLocation()
            pendingStart?.resolve(snapshot())
            pendingStart = nil
        case .notDetermined:
            break
        default:
            finish(notifyServer: lastAttempt > 0, startError: "permission_denied")
        }
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard active, !inFlight, !stopping, let share = share else { return }
        let current = now
        guard current < share.expiresAt else { finish(notifyServer: false, startError: "guest_expired"); return }
        guard current - lastAttempt >= 15000, let fix = locations.last, fix.horizontalAccuracy >= 0,
              CLLocationCoordinate2DIsValid(fix.coordinate) else { return }
        let fixAt = fix.timestamp.timeIntervalSince1970 * 1000
        let age = current - fixAt
        guard fixAt >= startedAt, age >= -1000, age <= 10000 else { return }
        lastAttempt = current
        inFlight = true
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        post(share, ["action":"gps_share", "token":share.token, "lon":fix.coordinate.longitude,
                     "lat":fix.coordinate.latitude, "at":formatter.string(from: fix.timestamp)]) { status, ok in
            self.inFlight = false
            if ok && self.active { self.sentAt = self.now }
            if self.stopping { self.drainStop(); return }
            if status == 401 || status == 403 || status == 409 {
                self.finish(notifyServer: false, startError: "gps_unavailable")
            }
        }
    }

    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        if (error as? CLError)?.code == .denied {
            finish(notifyServer: lastAttempt > 0, startError: "permission_denied")
        }
    }

    private func finish(notifyServer: Bool, startError: String) {
        pendingStart?.reject(startError)
        pendingStart = nil
        if !stopping {
            active = false
            manager.stopUpdatingLocation()
            manager.allowsBackgroundLocationUpdates = false
            expiryTimer?.invalidate()
            expiryTimer = nil
            sendStop = notifyServer
            stopping = true
        } else if notifyServer {
            sendStop = true
        }
        drainStop()
    }

    private func drainStop() {
        guard !inFlight else { return }
        if sendStop, let share = share, share.expiresAt > now {
            sendStop = false
            inFlight = true
            post(share, ["action":"gps_stop", "token":share.token]) { status, ok in
                self.inFlight = false
                self.completeStop(remoteFailed: !ok && status != 401 && status != 403 && status != 409)
            }
        } else {
            completeStop(remoteFailed: false)
        }
    }

    private func completeStop(remoteFailed: Bool) {
        share = nil
        stopping = false
        sendStop = false
        lastAttempt = 0
        let calls = stopCalls
        stopCalls = []
        calls.forEach { call in
            if remoteFailed { call.reject("gps_stop_unconfirmed") }
            else { call.resolve(snapshot()) }
        }
    }

    private func post(_ share: Share, _ body: [String: Any], completion: @escaping (Int, Bool) -> Void) {
        let remaining = (share.expiresAt - now) / 1000
        guard remaining > 0, let data = try? JSONSerialization.data(withJSONObject: body) else {
            completion(0, false); return
        }
        var request = URLRequest(url: share.endpoint, cachePolicy: .reloadIgnoringLocalCacheData,
                                 timeoutInterval: min(10, remaining))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(share.key, forHTTPHeaderField: "apikey")
        request.httpBody = data
        client.dataTask(with: request) { data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            let json = data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
            completion(status, status == 200 && json?["ok"] as? Bool == true)
        }.resume()
    }

    public func urlSession(_ session: URLSession, task: URLSessionTask,
                           willPerformHTTPRedirection response: HTTPURLResponse,
                           newRequest request: URLRequest,
                           completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

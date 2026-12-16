import Capacitor

@objc(HuntBridgeViewController)
final class HuntBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(HuntGpsPlugin())
    }
}

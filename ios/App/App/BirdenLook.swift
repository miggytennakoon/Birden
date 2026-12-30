import UIKit
import Capacitor

// Evening colours (v129), the part iOS paints: the strips behind the clock and at the bottom, the launch
// screen's copy, the keyboard, date pickers and the share sheet. The web page (birdenLook in index.html)
// owns the choice; it's kept here as well so it can be applied before the page loads.
enum BirdenLook: String {
    case off, auto, on

    private static let key = "birden_look"

    static var saved: BirdenLook {
        get { UserDefaults.standard.string(forKey: key).flatMap(BirdenLook.init) ?? .auto }
        set { UserDefaults.standard.set(newValue.rawValue, forKey: key) }
    }

    var style: UIUserInterfaceStyle {
        switch self {
        case .off: return .light
        case .auto: return .unspecified
        case .on: return .dark
        }
    }
}

class BirdenViewController: CAPBridgeViewController {
    // Runs before the page loads and before the splash plugin shows its copy of the launch screen.
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(BirdenLookPlugin())
        // Backdrop is cream or the evening colour. It replaces the fixed backgroundColor in capacitor.config.json.
        let backdrop = UIColor(named: "Backdrop")
        webView?.backgroundColor = backdrop
        webView?.scrollView.backgroundColor = backdrop
        webView?.underPageBackgroundColor = backdrop
        applyLook()
    }

    // The first moment there's a window.
    override func viewIsAppearing(_ animated: Bool) {
        super.viewIsAppearing(animated)
        view.window?.backgroundColor = UIColor(named: "Backdrop")
        applyLook()
    }

    func applyLook() {
        let style = BirdenLook.saved.style
        overrideUserInterfaceStyle = style
        viewIfLoaded?.window?.overrideUserInterfaceStyle = style
    }
}

@objc(BirdenLookPlugin)
class BirdenLookPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "BirdenLookPlugin"
    let jsName = "BirdenLook"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise)
    ]

    @objc func set(_ call: CAPPluginCall) {
        guard let look = call.getString("choice").flatMap(BirdenLook.init) else {
            call.reject("choice must be off, auto or on")
            return
        }
        DispatchQueue.main.async { [weak self] in
            BirdenLook.saved = look
            (self?.bridge?.viewController as? BirdenViewController)?.applyLook()
            call.resolve()
        }
    }
}

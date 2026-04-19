import UIKit
import Capacitor
import WebKit

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    // Resolves to #000000 in dark mode, #ffffff in light — matches the web CSS variables
    private let themeColor = UIColor { tc in
        tc.userInterfaceStyle == .dark
            ? UIColor(red: 0,   green: 0,   blue: 0,   alpha: 1)
            : UIColor(red: 1.0, green: 1.0, blue: 1.0, alpha: 1)
    }

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Three passes: immediately, after layout, after Capacitor finishes WebView setup
        DispatchQueue.main.async { self.applyBackground() }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { self.applyBackground() }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6)  { self.applyBackground() }
        return true
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        applyBackground()
    }

    private func applyBackground() {
        guard let window = window else { return }
        window.backgroundColor = themeColor
        colorNonWebViews(in: window)
    }

    // Recursively colour every native container view with the theme color,
    // but skip WKWebView — the web CSS controls its own background.
    private func colorNonWebViews(in view: UIView) {
        if view is WKWebView { return }
        view.backgroundColor = themeColor
        for sub in view.subviews { colorNonWebViews(in: sub) }
    }

    func applicationWillResignActive(_ application: UIApplication) {}
    func applicationDidEnterBackground(_ application: UIApplication) {}
    func applicationWillEnterForeground(_ application: UIApplication) {}
    func applicationWillTerminate(_ application: UIApplication) {}

    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }
}

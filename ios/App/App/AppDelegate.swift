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

        // CRITICAL: do NOT recolour the view tree while a modal is presented. This method runs
        // on every applicationDidBecomeActive — which fires when the Google sign-in web sheet
        // (ASWebAuthenticationSession) appears. On iPad that sheet is a .pageSheet sharing this
        // window, so recursively painting non-WKWebView views black painted the auth popup
        // black (the reported "consent → popup → black"). Only fill native gaps when our own
        // root content is frontmost; never touch a presented auth/Safari/share controller.
        if window.rootViewController?.presentedViewController != nil { return }

        // Colour only the root view controller's own view (fills the native gap behind the
        // WebView). Avoid the full recursive walk entirely — it was overreaching.
        if let rootView = window.rootViewController?.view, !(rootView is WKWebView) {
            rootView.backgroundColor = themeColor
        }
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

import UIKit
import Capacitor

class ViewController: CAPBridgeViewController {

    override func viewDidLoad() {
        super.viewDidLoad()
        applyBackground()
    }

    override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
        super.traitCollectionDidChange(previousTraitCollection)
        applyBackground()
    }

    private func applyBackground() {
        let dark = traitCollection.userInterfaceStyle == .dark
        let color = dark
            ? UIColor(red: 7/255, green: 8/255, blue: 15/255, alpha: 1)   // #07080f
            : UIColor(red: 244/255, green: 244/255, blue: 246/255, alpha: 1) // #f4f4f6
        view.backgroundColor = color
        webView?.isOpaque = true
        webView?.backgroundColor = color
        webView?.scrollView.backgroundColor = color
    }
}

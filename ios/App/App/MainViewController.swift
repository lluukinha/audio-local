import Capacitor
import UIKit

/// Controlador principal: registra o plugin local no bridge do Capacitor.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(AudioLocalNativePlugin())
    }
}

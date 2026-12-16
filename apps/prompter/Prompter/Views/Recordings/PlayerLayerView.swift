@preconcurrency import AVFoundation
import SwiftUI

/// Shows what an `AVPlayer` is playing.
struct PlayerLayerView: UIViewRepresentable {
  let player: AVPlayer

  func makeUIView(context: Context) -> PlayerView {
    let view = PlayerView()
    view.playerLayer.player = player
    view.playerLayer.videoGravity = .resizeAspect
    view.backgroundColor = .clear
    return view
  }

  func updateUIView(_ view: PlayerView, context: Context) {
    if view.playerLayer.player !== player { view.playerLayer.player = player }
  }

  final class PlayerView: UIView {
    override class var layerClass: AnyClass { AVPlayerLayer.self }
    var playerLayer: AVPlayerLayer { layer as! AVPlayerLayer }
  }
}

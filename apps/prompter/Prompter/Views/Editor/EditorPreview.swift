import SwiftUI

/// The video as it will be exported: the player, with captions and titles on top.
/// With `interactive`, titles, captions and overlay videos can be dragged and a filled frame can be repositioned.
struct EditorPreview: View {
  var model: EditorModel
  var interactive = false

  @State private var dragOrigin: CGPoint?
  @State private var pinchOrigin: Double?

  var body: some View {
    GeometryReader { proxy in
      let fitted = Self.fit(model.renderSize, in: proxy.size)
      let scale = fitted.width / max(model.renderSize.width, 1)
      ZStack(alignment: .topLeading) {
        video(fitted: fitted)
          .gesture(cropGesture(fitted: fitted), isEnabled: interactive && model.project.changesFrame && model.project.canvas.mode == .fill)
          .onTapGesture {
            if interactive, model.selectedText != nil || model.selectedClip != nil {
              model.selectedText = nil
              model.selectedClip = nil
            } else {
              model.togglePlay()
            }
          }

        ForEach(model.project.clips.filter { $0.span.contains(model.time) }) { clip in
          clipArea(clip, scale: scale, fitted: fitted)
        }

        ForEach(model.overlays.specs(at: model.time)) { spec in
          overlay(spec, scale: scale, fitted: fitted)
        }
      }
      .frame(width: fitted.width, height: fitted.height)
      .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
      .position(x: proxy.size.width / 2, y: proxy.size.height / 2)
    }
  }

  /// The player draws the framing itself. When it cannot, the same layout is made here from plain frames.
  @ViewBuilder
  private func video(fitted: CGSize) -> some View {
    let canvas = model.project.canvas
    if model.plainPreview, model.project.changesFrame {
      let source = model.sourceSize
      let fitScale = min(fitted.width / max(source.width, 1), fitted.height / max(source.height, 1))
      let fillScale = max(fitted.width / max(source.width, 1), fitted.height / max(source.height, 1))
      let scale = canvas.mode == .fill ? fillScale : fitScale
      let placed = CGSize(width: source.width * scale, height: source.height * scale)
      let cover = CGSize(width: source.width * fillScale, height: source.height * fillScale)
      ZStack {
        Color.black
        if canvas.mode == .fit, canvas.background == .blur {
          PlayerLayerView(player: model.player)
            .frame(width: cover.width, height: cover.height)
            .blur(radius: (6 + canvas.blurStrength * 44) * min(fitted.width, fitted.height) / 1080, opaque: true)
            .brightness(-0.06)
            .allowsHitTesting(false)
        }
        PlayerLayerView(player: model.player)
          .frame(width: placed.width, height: placed.height)
          .offset(
            x: canvas.offsetX * max(0, placed.width - fitted.width) / 2,
            y: canvas.offsetY * max(0, placed.height - fitted.height) / 2
          )
      }
      .frame(width: fitted.width, height: fitted.height)
      .clipped()
      .contentShape(Rectangle())
    } else {
      PlayerLayerView(player: model.player)
        .frame(width: fitted.width, height: fitted.height)
        .background(.black)
    }
  }

  static func fit(_ size: CGSize, in box: CGSize) -> CGSize {
    guard size.width > 0, size.height > 0, box.width > 0, box.height > 0 else { return .zero }
    let scale = min(box.width / size.width, box.height / size.height)
    return CGSize(width: size.width * scale, height: size.height * scale)
  }

  @ViewBuilder
  private func overlay(_ spec: OverlaySpec, scale: Double, fitted: CGSize) -> some View {
    if let image = OverlayPainter.shared.image(for: spec) {
      let isCaption = spec.id == "caption"
      let textID = UUID(uuidString: spec.id)
      let selected = interactive && textID != nil && textID == model.selectedText
      Image(uiImage: image)
        .resizable()
        .frame(width: image.size.width * scale, height: image.size.height * scale)
        .padding(6)
        .overlay {
          if selected {
            RoundedRectangle(cornerRadius: 6)
              .strokeBorder(.white, style: StrokeStyle(lineWidth: 1.5, dash: [5, 4]))
          }
        }
        .contentShape(Rectangle())
        .position(x: spec.center.x * scale, y: spec.center.y * scale)
        .allowsHitTesting(interactive)
        .onTapGesture {
          if let textID { model.selectedText = textID }
        }
        .gesture(
          DragGesture(minimumDistance: 2, coordinateSpace: .global)
            .onChanged { value in
              if isCaption {
                if dragOrigin == nil { dragOrigin = CGPoint(x: 0.5, y: model.project.captionY) }
                let y = (dragOrigin?.y ?? 0.78) + value.translation.height / fitted.height
                model.mutate(key: "caption-move") { $0.captionY = min(max(y, 0.08), 0.94) }
              } else if let textID, let item = model.project.texts.first(where: { $0.id == textID }) {
                if dragOrigin == nil {
                  dragOrigin = CGPoint(x: item.x, y: item.y)
                  model.selectedText = textID
                }
                let origin = dragOrigin ?? CGPoint(x: item.x, y: item.y)
                model.updateText(textID, key: "text-move") {
                  $0.x = min(max(origin.x + value.translation.width / fitted.width, 0.05), 0.95)
                  $0.y = min(max(origin.y + value.translation.height / fitted.height, 0.05), 0.95)
                }
              }
            }
            .onEnded { _ in
              dragOrigin = nil
              model.endGesture()
            }
        )
        .simultaneousGesture(
          MagnifyGesture()
            .onChanged { value in
              if isCaption {
                if pinchOrigin == nil { pinchOrigin = model.project.captionSize }
                let size = (pinchOrigin ?? 1) * value.magnification
                model.mutate(key: "caption-size") { $0.captionSize = min(max(size, 0.6), 1.8) }
              } else if let textID, let item = model.project.texts.first(where: { $0.id == textID }) {
                if pinchOrigin == nil { pinchOrigin = item.scale }
                let size = (pinchOrigin ?? 1) * value.magnification
                model.updateText(textID, key: "text-size") { $0.scale = min(max(size, 0.4), 3) }
              }
            }
            .onEnded { _ in
              pinchOrigin = nil
              model.endGesture()
            }
        )
    }
  }

  /// Where an overlay video sits. The player draws the picture; this takes the touches and shows the selection.
  /// When the player cannot draw it, a still stands in.
  @ViewBuilder
  private func clipArea(_ clip: EditProject.OverlayClip, scale: Double, fitted: CGSize) -> some View {
    let rect = clip.rect(in: model.renderSize)
    let selected = interactive && clip.id == model.selectedClip
    let corner = min(rect.width, rect.height) * scale * EditProject.OverlayClip.cornerFraction
    let pose = clip.pose(at: model.time)
    ZStack {
      if model.plainPreview, let poster = model.clipPosters[clip.fileName] {
        Image(uiImage: poster)
          .resizable()
          .clipShape(RoundedRectangle(cornerRadius: corner, style: .continuous))
          .blur(radius: pose.blur * min(rect.width, rect.height) * scale)
          .scaleEffect(pose.scale)
          .offset(x: pose.dx * fitted.width, y: pose.dy * fitted.height)
          .opacity(pose.opacity)
      } else {
        Color.clear
      }
    }
    .frame(width: rect.width * scale, height: rect.height * scale)
    .overlay {
      if selected {
        RoundedRectangle(cornerRadius: corner, style: .continuous)
          .strokeBorder(.white, style: StrokeStyle(lineWidth: 1.5, dash: [5, 4]))
      }
    }
    .contentShape(Rectangle())
    .position(x: rect.midX * scale, y: rect.midY * scale)
    .allowsHitTesting(interactive)
    .onTapGesture { model.selectedClip = clip.id }
    .gesture(
      DragGesture(minimumDistance: 2, coordinateSpace: .global)
        .onChanged { value in
          if dragOrigin == nil {
            dragOrigin = CGPoint(x: clip.x, y: clip.y)
            model.selectedClip = clip.id
          }
          let origin = dragOrigin ?? CGPoint(x: clip.x, y: clip.y)
          model.updateClip(clip.id, key: "clip-move") {
            $0.x = min(max(origin.x + value.translation.width / fitted.width, 0), 1)
            $0.y = min(max(origin.y + value.translation.height / fitted.height, 0), 1)
          }
        }
        .onEnded { _ in
          dragOrigin = nil
          model.endGesture()
        }
    )
    .simultaneousGesture(
      MagnifyGesture()
        .onChanged { value in
          if pinchOrigin == nil { pinchOrigin = clip.width }
          let width = (pinchOrigin ?? 1) * value.magnification
          model.updateClip(clip.id, key: "clip-size") { $0.width = min(max(width, 0.15), 3) }
        }
        .onEnded { _ in
          pinchOrigin = nil
          model.endGesture()
        }
    )
  }

  /// Dragging a filled frame slides the video under it.
  private func cropGesture(fitted: CGSize) -> some Gesture {
    DragGesture(minimumDistance: 4)
      .onChanged { value in
        let canvas = model.project.canvas
        if dragOrigin == nil { dragOrigin = CGPoint(x: canvas.offsetX, y: canvas.offsetY) }
        let origin = dragOrigin ?? .zero
        let source = model.sourceSize
        guard source.width > 0, source.height > 0 else { return }
        let fill = max(fitted.width / source.width, fitted.height / source.height)
        let overflow = CGSize(width: source.width * fill - fitted.width, height: source.height * fill - fitted.height)
        model.mutate(key: "crop") {
          if overflow.width > 1 { $0.canvas.offsetX = min(max(origin.x + value.translation.width / (overflow.width / 2), -1), 1) }
          if overflow.height > 1 { $0.canvas.offsetY = min(max(origin.y + value.translation.height / (overflow.height / 2), -1), 1) }
        }
      }
      .onEnded { _ in
        dragOrigin = nil
        model.endGesture()
      }
  }
}

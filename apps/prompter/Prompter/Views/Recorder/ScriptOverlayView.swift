import SwiftUI

/// The script, pinned near the front camera, scrolling steadily past the reading line.
/// Tap to play or pause, drag to move through it, pull the handle to resize the panel.
struct ScriptOverlayView: View {
  var model: RecorderViewModel
  /// Height of the whole recorder, for the resize handle.
  let containerHeight: CGFloat

  @AppStorage(PrompterSettings.fontSizeKey) private var fontSize = PrompterSettings.defaultFontSize
  @AppStorage(PrompterSettings.overlayHeightKey) private var heightFraction = PrompterSettings.defaultOverlayHeight
  @AppStorage(PrompterSettings.overlayOpacityKey) private var opacity = PrompterSettings.defaultOverlayOpacity
  @AppStorage(PrompterSettings.mirrorTextKey) private var mirror = false
  @State private var dragStartFraction: Double?
  @State private var isDraggingScript = false

  private var height: CGFloat { containerHeight * heightFraction }
  private var lineHeight: CGFloat { fontSize * 1.3 }
  /// Offset 0 puts the first line on the reading line.
  private var focusY: CGFloat { height * Teleprompter.focusFraction - lineHeight / 2 }

  var body: some View {
    TimelineView(.animation(paused: !model.isPlaying)) { context in
      scriptText
        .offset(y: focusY - model.prompter.offset(at: context.date))
        .frame(height: height, alignment: .top)
    }
    .frame(height: height)
    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
    .background(.black.opacity(opacity), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    .contentShape(Rectangle())
    .onTapGesture { model.togglePlay() }
    .gesture(
      DragGesture(minimumDistance: 4)
        .onChanged { value in
          if !isDraggingScript {
            isDraggingScript = true
            model.dragBegan()
          }
          model.drag(translation: value.translation.height)
        }
        .onEnded { _ in
          isDraggingScript = false
          model.dragEnded()
        }
    )
    .overlay(alignment: .top) {
      // The reading line: speak the words that pass here.
      Rectangle()
        .fill(Color.accentColor.opacity(0.9))
        .frame(width: 3, height: lineHeight)
        .clipShape(Capsule())
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.leading, 7)
        .offset(y: height * Teleprompter.focusFraction - lineHeight / 2)
        .allowsHitTesting(false)
    }
    .overlay(alignment: .center) {
      if !model.isPlaying {
        Image(systemName: "play.fill")
          .font(.title2)
          .foregroundStyle(.white.opacity(0.9))
          .padding(14)
          .background(.black.opacity(0.45), in: Circle())
          .allowsHitTesting(false)
          .transition(.scale.combined(with: .opacity))
      }
    }
    .animation(.spring(duration: 0.25), value: model.isPlaying)
    .overlay(alignment: .bottom) {
      Capsule()
        .fill(.white.opacity(0.6))
        .frame(width: 44, height: 5)
        .padding(.bottom, 8)
        .padding(.horizontal, 60)
        .padding(.top, 24)
        .contentShape(Rectangle())
        .gesture(
          DragGesture(minimumDistance: 1)
            .onChanged { value in
              if dragStartFraction == nil { dragStartFraction = heightFraction }
              let proposed = (dragStartFraction ?? heightFraction) + value.translation.height / containerHeight
              heightFraction = min(max(proposed, PrompterSettings.overlayHeightRange.lowerBound), PrompterSettings.overlayHeightRange.upperBound)
            }
            .onEnded { _ in
              dragStartFraction = nil
              UIImpactFeedbackGenerator(style: .light).impactOccurred()
            }
        )
    }
    .scaleEffect(x: mirror ? -1 : 1)
    .animation(.spring(duration: 0.25), value: mirror)
  }

  private var scriptText: some View {
    VStack(alignment: .leading, spacing: fontSize * 0.8) {
      ForEach(Array(model.paragraphs.enumerated()), id: \.offset) { _, paragraph in
        Text(paragraph)
          .font(.system(size: fontSize, weight: .medium, design: .rounded))
          .lineSpacing(fontSize * 0.2)
          .foregroundStyle(.white)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    // Never let the panel's height be proposed to the text, or it truncates with an ellipsis.
    .fixedSize(horizontal: false, vertical: true)
    .padding(.horizontal, 18)
    .onGeometryChange(for: CGFloat.self) { proxy in
      proxy.size.height
    } action: { contentHeight in
      model.layoutChanged(contentHeight: contentHeight, tailHeight: lineHeight)
    }
    .onChange(of: fontSize) { _, _ in
      // The geometry change fires after relayout; nothing else to do here.
    }
  }
}

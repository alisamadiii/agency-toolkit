import CoreImage
import UIKit

/// One caption or title, ready to draw: what it says, how it looks, and where its centre goes.
/// Sizes are in pixels of the edited video.
nonisolated struct OverlaySpec: Sendable, Hashable, Identifiable {
  var id: String
  var text: String
  var style: OverlayStyle
  var font: OverlayFont = .rounded
  var fontSize: Double
  var maxWidth: Double
  /// Word to colour in the highlight style.
  var activeWord: Int?
  /// Centre in the frame, y growing downwards.
  var center: CGPoint

  /// Everything that changes the picture; the centre does not.
  var imageKey: String {
    "\(style.rawValue)|\(font.rawValue)|\(Int(fontSize.rounded()))|\(Int(maxWidth.rounded()))|\(activeWord ?? -1)|\(text)"
  }
}

/// Works out which captions and titles are on screen at a moment. The preview and the export both ask here,
/// so they always agree.
nonisolated struct OverlayLayout: Sendable {
  let renderSize: CGSize
  let captions: [EditProject.ResolvedCaption]
  private let captionStyle: OverlayStyle
  private let captionFont: OverlayFont
  private let captionSize: Double
  private let captionY: Double
  private let texts: [EditProject.TextItem]

  init(project: EditProject, renderSize: CGSize) {
    self.renderSize = renderSize
    captions = project.showsCaptions ? project.resolvedCaptions() : []
    captionStyle = project.captionStyle
    captionFont = project.captionFont
    captionSize = project.captionSize
    captionY = project.captionY
    texts = project.texts
  }

  var isEmpty: Bool { captions.isEmpty && texts.isEmpty }

  private var base: Double { min(renderSize.width, renderSize.height) }
  private var maxWidth: Double { renderSize.width * 0.88 }

  func captionFontSize() -> Double { base * 0.062 * captionSize }
  func textFontSize(scale: Double) -> Double { base * 0.08 * scale }

  func caption(at time: Double) -> EditProject.ResolvedCaption? {
    captions.first { $0.span.contains(time) }
  }

  func specs(at time: Double) -> [OverlaySpec] {
    var specs: [OverlaySpec] = []
    if let caption = caption(at: time) {
      specs.append(OverlaySpec(
        id: "caption", text: caption.text, style: captionStyle, font: captionFont, fontSize: captionFontSize(), maxWidth: maxWidth,
        activeWord: captionStyle == .highlight ? caption.activeWord(at: time) : nil,
        center: CGPoint(x: renderSize.width / 2, y: renderSize.height * captionY)
      ))
    }
    for item in texts where item.span.contains(time) {
      specs.append(spec(for: item))
    }
    return specs
  }

  func spec(for item: EditProject.TextItem) -> OverlaySpec {
    OverlaySpec(
      id: item.id.uuidString, text: item.text.isEmpty ? "Text" : item.text, style: item.style,
      font: item.font, fontSize: textFontSize(scale: item.scale), maxWidth: maxWidth, activeWord: nil,
      center: CGPoint(x: renderSize.width * item.x, y: renderSize.height * item.y)
    )
  }
}

/// Draws captions and titles into images. Safe to call from any thread; the result is cached.
nonisolated final class OverlayPainter: @unchecked Sendable {
  static let shared = OverlayPainter()

  private let images = NSCache<NSString, UIImage>()
  private let coreImages = NSCache<NSString, CIImage>()

  private init() {
    images.countLimit = 200
    coreImages.countLimit = 200
  }

  func image(for spec: OverlaySpec) -> UIImage? {
    let key = spec.imageKey as NSString
    if let cached = images.object(forKey: key) { return cached }
    guard let image = Self.draw(spec) else { return nil }
    images.setObject(image, forKey: key)
    return image
  }

  func coreImage(for spec: OverlaySpec) -> CIImage? {
    let key = spec.imageKey as NSString
    if let cached = coreImages.object(forKey: key) { return cached }
    guard let cgImage = image(for: spec)?.cgImage else { return nil }
    let image = CIImage(cgImage: cgImage)
    coreImages.setObject(image, forKey: key)
    return image
  }

  static let highlightColor = UIColor(red: 1, green: 0.84, blue: 0.04, alpha: 1)

  private static func draw(_ spec: OverlaySpec) -> UIImage? {
    let font = spec.font.uiFont(size: spec.fontSize)
    let paragraph = NSMutableParagraphStyle()
    paragraph.alignment = .center
    paragraph.lineBreakMode = .byWordWrapping

    let fill = NSMutableAttributedString(string: spec.text, attributes: [
      .font: font, .foregroundColor: UIColor.white, .paragraphStyle: paragraph,
    ])
    if let activeWord = spec.activeWord, let range = wordRange(activeWord, in: spec.text) {
      fill.addAttribute(.foregroundColor, value: highlightColor, range: range)
    }

    let boxed = spec.style == .box
    let stroke = spec.fontSize * 0.16
    let padX = boxed ? spec.fontSize * 0.5 : stroke
    let padY = boxed ? spec.fontSize * 0.28 : stroke
    let limit = CGSize(width: max(spec.maxWidth - padX * 2, spec.fontSize), height: .greatestFiniteMagnitude)
    let measured = fill.boundingRect(with: limit, options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
    let textSize = CGSize(width: ceil(measured.width), height: ceil(measured.height))
    let size = CGSize(width: ceil(textSize.width + padX * 2), height: ceil(textSize.height + padY * 2))
    guard size.width > 0, size.height > 0 else { return nil }

    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = false
    let textRect = CGRect(x: padX, y: padY, width: textSize.width, height: textSize.height)
    return UIGraphicsImageRenderer(size: size, format: format).image { context in
      if boxed {
        UIColor.black.setFill()
        UIBezierPath(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: spec.fontSize * 0.38).fill()
      } else {
        context.cgContext.setLineJoin(.round)
        let outline = NSMutableAttributedString(attributedString: fill)
        outline.addAttributes([
          .strokeColor: UIColor.black,
          .strokeWidth: stroke / spec.fontSize * 100 * 2,
          .foregroundColor: UIColor.black,
        ], range: NSRange(location: 0, length: outline.length))
        outline.draw(with: textRect, options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
      }
      fill.draw(with: textRect, options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
    }
  }

  /// The UTF-16 range of the `index`-th whitespace-separated word.
  static func wordRange(_ index: Int, in text: String) -> NSRange? {
    var current = 0
    var start: String.Index?
    var position = text.startIndex
    while position <= text.endIndex {
      let atEnd = position == text.endIndex
      let isSpace = atEnd || text[position].isWhitespace
      if !isSpace, start == nil { start = position }
      if isSpace, let wordStart = start {
        if current == index { return NSRange(wordStart..<position, in: text) }
        current += 1
        start = nil
      }
      if atEnd { break }
      position = text.index(after: position)
    }
    return nil
  }
}

nonisolated extension OverlayFont {
  /// The face at `size`. A face the phone does not have falls back to the rounded system font.
  func uiFont(size: Double) -> UIFont {
    if let faceName, let font = UIFont(name: faceName, size: size) { return font }
    let base = UIFont.systemFont(ofSize: size, weight: .heavy)
    let design: UIFontDescriptor.SystemDesign = switch self {
    case .classic: .default
    case .serif: .serif
    default: .rounded
    }
    guard let descriptor = base.fontDescriptor.withDesign(design) else { return base }
    return UIFont(descriptor: descriptor, size: size)
  }
}

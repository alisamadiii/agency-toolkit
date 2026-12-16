import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

// MARK: Pauses

struct PausePanel: View {
  var model: EditorModel
  @AppStorage(PrompterSettings.minPauseKey) private var minPause = PrompterSettings.defaultMinPause

  var body: some View {
    let found = model.pausePreview(minPause: minPause)
    VStack(spacing: 10) {
      if !model.levelsLoaded {
        ProgressView("Listening for pauses…")
          .frame(maxWidth: .infinity, minHeight: 80)
      } else if !model.hasLevels {
        Text("This recording has no sound, so there are no pauses to find.")
          .font(.footnote)
          .foregroundStyle(.secondary)
          .frame(maxWidth: .infinity, minHeight: 80)
      } else {
        HStack {
          Text("Cut pauses longer than")
          Spacer()
          Text("\(minPause.formatted(.number.precision(.fractionLength(1)))) s")
            .monospacedDigit()
            .foregroundStyle(.secondary)
        }
        .font(.footnote)
        Slider(value: $minPause, in: PrompterSettings.minPauseRange, step: 0.1)
        HStack(spacing: 10) {
          if model.project.hasCuts {
            Button("Restore Cuts") { model.restoreCuts() }
              .buttonStyle(.bordered)
          }
          Button {
            model.removePauses(minPause: minPause)
          } label: {
            Text(found.count == 0
              ? "No Pauses Found"
              : "Remove \(found.count) Pause\(found.count == 1 ? "" : "s") · −\(found.seconds.formatted(.number.precision(.fractionLength(1)))) s")
              .frame(maxWidth: .infinity)
          }
          .buttonStyle(.borderedProminent)
          .disabled(found.count == 0)
        }
        .font(.subheadline.weight(.semibold))
      }
    }
  }
}

// MARK: Speed

struct SpeedPanel: View {
  var model: EditorModel

  var body: some View {
    VStack(spacing: 10) {
      HStack(spacing: 6) {
        ForEach(EditProject.speeds, id: \.self) { speed in
          let chosen = model.currentSpeed == speed
          Button {
            model.setSpeed(speed)
          } label: {
            Text("\(speed.formatted(.number.precision(.fractionLength(0...2))))×")
              .font(.subheadline.weight(.semibold).monospacedDigit())
              .frame(maxWidth: .infinity)
              .padding(.vertical, 10)
              .background(chosen ? Color.accentColor : Color(white: 0.2), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
              .foregroundStyle(.white)
          }
          .buttonStyle(.plain)
        }
      }
      Text(model.selectedSegment == nil
        ? "Changes the whole video. Tap a clip in the timeline to change only that clip."
        : "Changes the selected clip. Your voice keeps its pitch.")
        .font(.footnote)
        .foregroundStyle(.secondary)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
    .animation(.spring(duration: 0.25), value: model.currentSpeed)
  }
}

// MARK: Aspect

struct AspectPanel: View {
  var model: EditorModel

  var body: some View {
    let canvas = model.project.canvas
    VStack(spacing: 10) {
      HStack(spacing: 6) {
        ForEach(EditProject.Aspect.allCases) { aspect in
          let chosen = canvas.aspect == aspect
          Button {
            model.mutate { $0.canvas.aspect = aspect }
            UISelectionFeedbackGenerator().selectionChanged()
          } label: {
            VStack(spacing: 5) {
              RoundedRectangle(cornerRadius: 3)
                .strokeBorder(.white, lineWidth: 1.5)
                .aspectRatio(aspect.ratio ?? 0.7, contentMode: .fit)
                .frame(width: 22, height: 22)
              Text(aspect.title)
                .font(.caption2.weight(.semibold))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 8)
            .background(chosen ? Color.accentColor : Color(white: 0.2), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            .foregroundStyle(.white)
          }
          .buttonStyle(.plain)
        }
      }
      if canvas.aspect != .original {
        Picker("Framing", selection: model.binding(\.canvas.mode)) {
          Text("Fit").tag(EditProject.FrameMode.fit)
          Text("Fill").tag(EditProject.FrameMode.fill)
        }
        .pickerStyle(.segmented)
        if canvas.mode == .fit {
          HStack(spacing: 12) {
            Picker("Background", selection: model.binding(\.canvas.background)) {
              Text("Blur").tag(EditProject.Background.blur)
              Text("Black").tag(EditProject.Background.black)
            }
            .pickerStyle(.segmented)
            .frame(width: 150)
            if canvas.background == .blur {
              Image(systemName: "drop")
                .foregroundStyle(.secondary)
              Slider(value: model.binding(\.canvas.blurStrength, key: "blur"), in: 0.1...1) { editing in
                if !editing { model.endGesture() }
              }
            } else {
              Spacer()
            }
          }
        } else {
          Text("Drag the video to choose what stays in the frame.")
            .font(.footnote)
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
    }
    .animation(.spring(duration: 0.25), value: canvas)
  }
}

// MARK: Styles

struct OverlayStylePicker: View {
  @Binding var selection: OverlayStyle
  var styles = OverlayStyle.allCases

  var body: some View {
    HStack(spacing: 6) {
      ForEach(styles) { style in
        Button {
          selection = style
          UISelectionFeedbackGenerator().selectionChanged()
        } label: {
          VStack(spacing: 5) {
            sample(style)
              .frame(height: 26)
            Text(style.title)
              .font(.caption2.weight(.semibold))
              .foregroundStyle(.white)
          }
          .frame(maxWidth: .infinity)
          .padding(.vertical, 8)
          .background(Color(white: 0.2), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
          .overlay {
            if selection == style {
              RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(Color.accentColor, lineWidth: 2)
            }
          }
        }
        .buttonStyle(.plain)
      }
    }
  }

  @ViewBuilder
  private func sample(_ style: OverlayStyle) -> some View {
    let font = Font.system(size: 15, weight: .heavy, design: .rounded)
    switch style {
    case .box:
      Text("Aa")
        .font(font)
        .foregroundStyle(.white)
        .padding(.horizontal, 8)
        .padding(.vertical, 2)
        .background(.black, in: RoundedRectangle(cornerRadius: 5))
    case .outline:
      Text("Aa")
        .font(font)
        .foregroundStyle(.white)
        .shadow(color: .black, radius: 0.5, x: 1, y: 1)
        .shadow(color: .black, radius: 0.5, x: -1, y: -1)
    case .highlight:
      (Text("A").foregroundStyle(Color(uiColor: OverlayPainter.highlightColor)) + Text("a").foregroundStyle(.white))
        .font(font)
        .shadow(color: .black, radius: 0.5, x: 1, y: 1)
        .shadow(color: .black, radius: 0.5, x: -1, y: -1)
    }
  }
}

/// One row of typefaces, each shown in its own face.
struct OverlayFontPicker: View {
  @Binding var selection: OverlayFont

  var body: some View {
    ScrollViewReader { scroll in
      ScrollView(.horizontal, showsIndicators: false) {
        HStack(spacing: 6) {
          ForEach(OverlayFont.allCases) { font in
            Button {
              selection = font
              UISelectionFeedbackGenerator().selectionChanged()
            } label: {
              VStack(spacing: 3) {
                Text("Aa")
                  .font(Font(font.uiFont(size: 18) as CTFont))
                  .frame(height: 24)
                Text(font.title)
                  .font(.caption2)
              }
              .foregroundStyle(.white)
              .frame(width: 74)
              .padding(.vertical, 7)
              .background(Color(white: 0.2), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
              .overlay {
                if selection == font {
                  RoundedRectangle(cornerRadius: 10, style: .continuous).strokeBorder(Color.accentColor, lineWidth: 2)
                }
              }
            }
            .buttonStyle(.plain)
            .id(font)
          }
        }
      }
      .onAppear { scroll.scrollTo(selection, anchor: .center) }
    }
  }
}

// MARK: Captions

struct CaptionPanel: View {
  var model: EditorModel
  @State private var showLines = false
  @State private var confirmRemove = false

  var body: some View {
    VStack(spacing: 10) {
      if case .working(let status) = model.captionStatus {
        VStack(spacing: 10) {
          ProgressView(status)
          Button("Cancel") { model.cancelCaptions() }
            .buttonStyle(.bordered)
        }
        .frame(maxWidth: .infinity, minHeight: 90)
      } else if model.project.captions.isEmpty {
        empty
      } else {
        controls
      }
    }
    .sheet(isPresented: $showLines) {
      CaptionLineEditor(model: model)
    }
    .confirmationDialog("Remove all captions?", isPresented: $confirmRemove, titleVisibility: .visible) {
      Button("Remove Captions", role: .destructive) { model.removeCaptions() }
    } message: {
      Text("Undo brings them back.")
    }
  }

  private var empty: some View {
    VStack(spacing: 10) {
      if case .failed(let reason) = model.captionStatus {
        Label(reason, systemImage: "exclamationmark.triangle.fill")
          .font(.footnote)
          .foregroundStyle(.orange)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
      if !model.hasSound {
        Text("This recording has no sound to caption.")
          .font(.footnote)
          .foregroundStyle(.secondary)
      } else if model.canTranscribe {
        Button {
          UIImpactFeedbackGenerator(style: .medium).impactOccurred()
          model.generateCaptions()
        } label: {
          Label("Make Captions From My Voice", systemImage: "captions.bubble.fill")
            .font(.subheadline.weight(.semibold))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 4)
        }
        .buttonStyle(.borderedProminent)
        Text("Your words are turned into captions on this iPhone. Nothing is uploaded. Change the language in Settings.")
          .font(.footnote)
          .foregroundStyle(.secondary)
          .frame(maxWidth: .infinity, alignment: .leading)
      } else {
        Text("Captions from your voice need iOS 26 or later.")
          .font(.footnote)
          .foregroundStyle(.secondary)
      }
    }
    .frame(maxWidth: .infinity, minHeight: 90)
  }

  private var controls: some View {
    VStack(spacing: 10) {
      OverlayStylePicker(selection: model.binding(\.captionStyle))
      OverlayFontPicker(selection: model.binding(\.captionFont))
      HStack(spacing: 10) {
        Image(systemName: "textformat.size")
          .foregroundStyle(.secondary)
        Slider(value: model.binding(\.captionSize, key: "caption-size"), in: 0.6...1.8) { editing in
          if !editing { model.endGesture() }
        }
        Image(systemName: "arrow.up.and.down")
          .foregroundStyle(.secondary)
        Slider(value: model.binding(\.captionY, key: "caption-move"), in: 0.08...0.94) { editing in
          if !editing { model.endGesture() }
        }
      }
      HStack(spacing: 8) {
        Toggle("Show", isOn: model.binding(\.captionsEnabled))
          .toggleStyle(.button)
        Button("Edit Words", systemImage: "pencil") { showLines = true }
        Spacer()
        Menu("More", systemImage: "ellipsis.circle") {
          if model.canTranscribe {
            Button("Make Again", systemImage: "arrow.clockwise") { model.generateCaptions() }
          }
          Button("Remove Captions", systemImage: "trash", role: .destructive) { confirmRemove = true }
        }
        .labelStyle(.iconOnly)
      }
      .buttonStyle(.bordered)
      .font(.subheadline)
    }
  }
}

/// Fix what the transcriber misheard, line by line.
struct CaptionLineEditor: View {
  var model: EditorModel
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    NavigationStack {
      List {
        ForEach(model.project.captions) { line in
          HStack(alignment: .firstTextBaseline, spacing: 12) {
            Button(line.start.preciseClock) {
              if let time = model.project.outputTime(forSource: line.start + 0.05) { model.seek(to: time) }
            }
            .font(.caption.monospacedDigit())
            .buttonStyle(.borderless)
            .frame(width: 52, alignment: .leading)
            TextField("Caption", text: Binding(
              get: { model.project.captions.first { $0.id == line.id }?.text ?? "" },
              set: { text in
                model.mutate(key: "caption-text-\(line.id)") { project in
                  guard let index = project.captions.firstIndex(where: { $0.id == line.id }) else { return }
                  project.captions[index].text = text
                }
              }
            ), axis: .vertical)
            .opacity(model.project.outputTime(forSource: (line.start + line.end) / 2) == nil ? 0.4 : 1)
          }
          .swipeActions {
            Button("Delete", systemImage: "trash", role: .destructive) {
              model.mutate { $0.captions.removeAll { $0.id == line.id } }
            }
          }
        }
      }
      .overlay {
        if model.project.captions.isEmpty {
          ContentUnavailableView("No Captions", systemImage: "captions.bubble")
        }
      }
      .navigationTitle("Edit Captions")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .confirmationAction) {
          Button("Done") {
            model.endGesture()
            dismiss()
          }
        }
      }
    }
    .preferredColorScheme(.dark)
  }
}

// MARK: Text

struct TextPanel: View {
  var model: EditorModel
  @FocusState private var typing: Bool

  private var selected: EditProject.TextItem? {
    model.project.texts.first { $0.id == model.selectedText }
  }

  var body: some View {
    VStack(spacing: 10) {
      if let item = selected {
        HStack(spacing: 8) {
          TextField("Text", text: Binding(
            get: { model.project.texts.first { $0.id == item.id }?.text ?? "" },
            set: { text in model.updateText(item.id, key: "text-words") { $0.text = text } }
          ), axis: .vertical)
          .lineLimit(1...3)
          .focused($typing)
          .padding(.horizontal, 12)
          .padding(.vertical, 9)
          .background(Color(white: 0.2), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
          if typing {
            Button("OK") {
              typing = false
              model.endGesture()
            }
            .fontWeight(.semibold)
          } else {
            Button("Delete", systemImage: "trash", role: .destructive) { model.deleteText(item.id) }
              .labelStyle(.iconOnly)
              .buttonStyle(.bordered)
          }
        }
        if !typing {
          OverlayStylePicker(
            selection: Binding(get: { item.style }, set: { style in model.updateText(item.id) { $0.style = style } }),
            styles: [.box, .outline]
          )
          OverlayFontPicker(
            selection: Binding(get: { item.font }, set: { font in model.updateText(item.id) { $0.font = font } })
          )
          HStack(spacing: 10) {
            Image(systemName: "textformat.size")
              .foregroundStyle(.secondary)
            Slider(
              value: Binding(get: { item.scale }, set: { scale in model.updateText(item.id, key: "text-size") { $0.scale = scale } }),
              in: 0.4...3
            ) { editing in
              if !editing { model.endGesture() }
            }
          }
          Text("Drag it on the video to place it. Drag it on the timeline to choose when it shows.")
            .font(.footnote)
            .foregroundStyle(.secondary)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
      } else {
        Button {
          model.addText()
        } label: {
          Label("Add Text", systemImage: "plus")
            .font(.subheadline.weight(.semibold))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 4)
        }
        .buttonStyle(.borderedProminent)
        Text(model.project.texts.isEmpty
          ? "Adds a title at the playhead."
          : "Tap a title on the video or the timeline to change it.")
          .font(.footnote)
          .foregroundStyle(.secondary)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .animation(.spring(duration: 0.25), value: model.selectedText)
  }
}

// MARK: Overlay video

/// A video picked from Photos, copied to a place the app can read.
nonisolated struct PickedMovie: Transferable {
  let url: URL

  static var transferRepresentation: some TransferRepresentation {
    FileRepresentation(importedContentType: .movie) { received in
      let ext = received.file.pathExtension.isEmpty ? "mov" : received.file.pathExtension
      let copy = FileManager.default.temporaryDirectory.appendingPathComponent("picked-\(UUID().uuidString).\(ext)")
      try FileManager.default.copyItem(at: received.file, to: copy)
      return PickedMovie(url: copy)
    }
  }
}

/// A picture from the clipboard.
nonisolated struct PastedImage: Transferable {
  let data: Data

  static var transferRepresentation: some TransferRepresentation {
    DataRepresentation(importedContentType: .image) { PastedImage(data: $0) }
  }
}

struct OverlayPanel: View {
  var model: EditorModel
  @State private var picking = false
  @State private var photo: PhotosPickerItem?
  @State private var loadingPhoto = false
  @State private var recording = false

  private var selected: EditProject.OverlayClip? {
    model.project.clips.first { $0.id == model.selectedClip }
  }

  var body: some View {
    VStack(spacing: 10) {
      if model.isAddingClip || loadingPhoto {
        ProgressView("Adding…")
          .frame(maxWidth: .infinity, minHeight: 70)
      } else if let clip = selected {
        controls(clip)
      } else {
        Grid(horizontalSpacing: 8, verticalSpacing: 8) {
          GridRow {
            PhotosPicker(selection: $photo, matching: .any(of: [.images, .videos]), preferredItemEncoding: .current) {
              Label("Photos", systemImage: "photo.on.rectangle")
                .frame(maxWidth: .infinity)
                .padding(.vertical, 4)
            }
            .buttonStyle(.borderedProminent)
            Button {
              picking = true
            } label: {
              Label("Files", systemImage: "folder")
                .frame(maxWidth: .infinity)
                .padding(.vertical, 4)
            }
            .buttonStyle(.bordered)
          }
          GridRow {
            Button {
              model.pause()
              recording = true
            } label: {
              Label("Record", systemImage: "video.fill")
                .frame(maxWidth: .infinity)
                .padding(.vertical, 4)
            }
            .buttonStyle(.bordered)
            // The system's own button: it reads the clipboard without the "Allow Paste" question,
            // and greys out when no picture is copied.
            PasteButton(payloadType: PastedImage.self) { pasted in
              guard let image = pasted.first else { return }
              Task { @MainActor in model.addImage(image.data, title: "Pasted image") }
            }
            .labelStyle(.titleAndIcon)
            .buttonBorderShape(.capsule)
            .frame(maxWidth: .infinity)
          }
        }
        .font(.subheadline.weight(.semibold))
        Text(model.project.clips.isEmpty
          ? "Puts a video or picture on top of yours at the playhead, like a screen recording. Captions stay above it."
          : "Tap one on the timeline to change it, or add another.")
          .font(.footnote)
          .foregroundStyle(.secondary)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .animation(.spring(duration: 0.25), value: model.selectedClip)
    .fileImporter(isPresented: $picking, allowedContentTypes: [.movie, .image]) { result in
      switch result {
      case .success(let url):
        guard UTType(filenameExtension: url.pathExtension)?.conforms(to: .image) == true else {
          model.addClip(from: url)
          return
        }
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        if let data = try? Data(contentsOf: url) {
          model.addImage(data, title: url.deletingPathExtension().lastPathComponent)
        } else {
          model.message = "That image could not be read."
        }
      case .failure(let error): model.message = error.localizedDescription
      }
    }
    .fullScreenCover(isPresented: $recording) {
      ClipRecorderView { url in model.addClip(from: url, title: "Recording", temporary: true) }
    }
    #if DEBUG
    .task {
      let wanted = ProcessInfo.processInfo.environment["PROMPTER_RECORD"]
      if wanted == "open" || wanted == "sample" { recording = true }
    }
    #endif
    .onChange(of: photo) { _, item in
      guard let item else { return }
      photo = nil
      loadingPhoto = true
      Task {
        defer { loadingPhoto = false }
        do {
          // A Live Photo counts as a picture.
          if item.supportedContentTypes.contains(where: { $0.conforms(to: .image) }) {
            guard let data = try await item.loadTransferable(type: Data.self) else {
              model.message = "That photo could not be read from Photos."
              return
            }
            model.addImage(data, title: "Photo")
          } else {
            guard let movie = try await item.loadTransferable(type: PickedMovie.self) else {
              model.message = "That video could not be read from Photos."
              return
            }
            model.addClip(from: movie.url, title: "Video", temporary: true)
          }
        } catch {
          model.message = "That could not be read from Photos: \(error.localizedDescription)"
        }
      }
    }
  }

  private func controls(_ clip: EditProject.OverlayClip) -> some View {
    VStack(spacing: 10) {
      HStack(spacing: 8) {
        Button("Fit") {
          model.updateClip(clip.id) {
            $0.width = $0.fitWidth(in: model.renderSize)
            $0.x = 0.5
            $0.y = 0.5
          }
        }
        Button("Fill") {
          model.updateClip(clip.id) {
            $0.width = $0.fillWidth(in: model.renderSize)
            $0.x = 0.5
            $0.y = 0.5
          }
        }
        Button("Small") {
          model.updateClip(clip.id) {
            $0.width = min($0.fitWidth(in: model.renderSize), 0.45)
            $0.x = 0.7
            $0.y = 0.25
          }
        }
        Spacer()
        Button("Delete", systemImage: "trash", role: .destructive) { model.deleteClip(clip.id) }
          .labelStyle(.iconOnly)
      }
      .buttonStyle(.bordered)
      .font(.subheadline)
      HStack(spacing: 8) {
        animationMenu("In", current: clip.intro, intro: true, clip: clip)
        animationMenu("Out", current: clip.outro, intro: false, clip: clip)
      }
      if model.hasSound(clip) {
      HStack(spacing: 10) {
        Label("Sound", systemImage: clip.volume > 0 ? "speaker.wave.2.fill" : "speaker.slash.fill")
          .font(.footnote)
          .frame(width: 76, alignment: .leading)
        Slider(
          value: Binding(get: { clip.volume }, set: { volume in model.updateClip(clip.id, key: "clip-volume") { $0.volume = volume } }),
          in: 0...1
        ) { editing in
          if !editing { model.endGesture() }
        }
        Text("\(Int((clip.volume * 100).rounded()))%")
          .font(.footnote.monospacedDigit())
          .foregroundStyle(.secondary)
          .frame(width: 40, alignment: .trailing)
      }
      }
      Text("Drag it on the video to place it, pinch to resize. Drag it on the timeline to choose when it shows.")
        .font(.footnote)
        .foregroundStyle(.secondary)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}

extension OverlayPanel {
  /// One of the two animation choices: how the clip arrives, or how it leaves.
  fileprivate func animationMenu(
    _ title: String, current: EditProject.ClipAnimation?, intro: Bool, clip: EditProject.OverlayClip
  ) -> some View {
    Menu {
      Picker(title, selection: Binding(
        get: { current },
        set: { model.setAnimation($0, intro: intro, for: clip.id) }
      )) {
        Text("None").tag(EditProject.ClipAnimation?.none)
        ForEach(EditProject.ClipAnimation.allCases, id: \.self) { animation in
          Text(animation.title).tag(EditProject.ClipAnimation?.some(animation))
        }
      }
      let sound = intro ? clip.introSound : clip.outroSound
      Picker("Sound", selection: Binding(
        get: { sound },
        set: { model.setSound($0, intro: intro, for: clip.id) }
      )) {
        Label("No sound", systemImage: "speaker.slash").tag(EditProject.SoundEffect?.none)
        ForEach(EditProject.SoundEffect.allCases, id: \.self) { effect in
          Label(effect.title, systemImage: "speaker.wave.2").tag(EditProject.SoundEffect?.some(effect))
        }
      }
      .pickerStyle(.menu)
    } label: {
      HStack(spacing: 6) {
        Image(systemName: intro ? "arrow.right.to.line" : "arrow.right.square")
        Text(title).foregroundStyle(.secondary)
        Text(current?.title ?? "None").fontWeight(.semibold)
        if (intro ? clip.introSound : clip.outroSound) != nil {
          Image(systemName: "speaker.wave.2.fill").font(.caption).foregroundStyle(.secondary)
        }
        Spacer(minLength: 0)
        Image(systemName: "chevron.up.chevron.down").font(.caption2).foregroundStyle(.secondary)
      }
      .font(.subheadline)
      .padding(.horizontal, 12)
      .padding(.vertical, 9)
      .frame(maxWidth: .infinity)
      .background(.quaternary, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
    }
  }
}

// MARK: Music

struct MusicPanel: View {
  var model: EditorModel
  @State private var picking = false

  var body: some View {
    VStack(spacing: 10) {
      if let music = model.project.music {
        HStack {
          Label(music.title, systemImage: "music.note")
            .font(.subheadline.weight(.semibold))
            .lineLimit(1)
          Spacer()
          Button("Change") { picking = true }
          Button("Remove", systemImage: "trash", role: .destructive) { model.removeMusic() }
            .labelStyle(.iconOnly)
        }
        .buttonStyle(.bordered)
        .font(.subheadline)
        volume("Music", symbol: "music.note", value: Binding(
          get: { model.project.music?.volume ?? 0 },
          set: { volume in model.mutate(key: "music-volume") { $0.music?.volume = volume } }
        ))
      } else {
        Button {
          picking = true
        } label: {
          Label("Choose Music From Files", systemImage: "folder")
            .font(.subheadline.weight(.semibold))
            .frame(maxWidth: .infinity)
            .padding(.vertical, 4)
        }
        .buttonStyle(.borderedProminent)
      }
      if model.hasSound {
        volume("Voice", symbol: "mic.fill", value: model.binding(\.voiceVolume, key: "voice-volume"))
      }
      if model.project.music != nil {
        Toggle("Fade out at the end", isOn: Binding(
          get: { model.project.music?.fadeOut ?? true },
          set: { fade in model.mutate { $0.music?.fadeOut = fade } }
        ))
        .font(.subheadline)
      } else {
        Text("The song plays under your voice and repeats if the video is longer.")
          .font(.footnote)
          .foregroundStyle(.secondary)
          .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .fileImporter(isPresented: $picking, allowedContentTypes: [.audio]) { result in
      switch result {
      case .success(let url): model.setMusic(from: url)
      case .failure(let error): model.message = error.localizedDescription
      }
    }
  }

  private func volume(_ title: String, symbol: String, value: Binding<Double>) -> some View {
    HStack(spacing: 10) {
      Label(title, systemImage: symbol)
        .font(.footnote)
        .frame(width: 76, alignment: .leading)
      Slider(value: value, in: 0...1) { editing in
        if !editing { model.endGesture() }
      }
      Text("\(Int((value.wrappedValue * 100).rounded()))%")
        .font(.footnote.monospacedDigit())
        .foregroundStyle(.secondary)
        .frame(width: 40, alignment: .trailing)
    }
  }
}

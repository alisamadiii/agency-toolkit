# Prompter (native iOS)

A teleprompter camera with a small video editor. Write what you want to say, then record yourself while the script floats at the top of the screen, right under the front camera, so you can glance at it without losing eye contact. The script scrolls at a steady pace you set, and you speak along with it. Recordings stay in the app, where you can watch them, cut the pauses, add captions and send the result to Photos.

## How it works

1. **Scripts**: write or paste the whole thing, as many paragraphs as you like. Every line break starts a new paragraph in the overlay.
2. **Record**: full-screen camera (front or back, flip any time you're not recording). The script sits in a dark panel at the top; drag its handle to make it taller or shorter. Tap **Record**; when you stop, the clip goes to the **Recordings** tab (portrait 1080×1920, HEVC with AAC audio). Nothing is sent to Photos until you ask.
3. **Scroll**: the script moves up past the reading line (the accent mark on the left) at a words-per-minute pace. It starts when you press Record (can be turned off in Settings). Tap the script or the play button to pause and resume, − and + change the pace live, drag the script to move through it, ↺ goes back to the top. It stops by itself at the end.
4. **Recordings**: a grid of your clips. Open one to watch it, then **Save to Photos**, **Share** or **Edit**. Long-press a clip for the same actions plus Duplicate and Delete.
5. **Edit**: see below.
6. **Settings**: text size, panel height and darkness, mirror text (for teleprompter glass), pace, start-with-recording, starting camera, and the editing defaults (caption language and style, shortest pause to cut, blurred background).

Locking the phone, taking a call or leaving the app while recording finishes and keeps the clip you have so far.

### Editor

Editing never changes the original file. An edit is a small piece of data (`EditProject`, stored on the `Recording`) that is applied when the clip plays and when it is exported, so everything can be undone, and a clip with no edits is sent to Photos as the original file with no re-encode.

- **Timeline**: thumbnails and waveform under a fixed playhead. Drag to scrub, swipe to keep it gliding at the speed of your finger (touch to stop), pinch to zoom, tap a clip to select it, drag its yellow ends to trim. Undo and redo at the top.
- **Split** at the playhead, **Delete** the selected clip.
- **Pauses**: finds the silences and cuts them in one tap. The slider sets the shortest pause that counts (0.4 to 2 s). A little air is kept around the words.
- **Speed**: 0.5× to 2× on the selected clip, voice pitch kept.
- **Aspect**: Original, 9:16, 1:1, 4:5, 16:9. **Fill** crops (drag the video to choose what stays). **Fit** shows the whole picture and fills the rest with **Blur** (the same video, enlarged and blurred) or **Black**. Blur is the default and can be changed in Settings.
- **Captions**: made from your voice on the phone (`SpeechAnalyzer`, iOS 26 or later, one-time language download). Styles: **Box** (white on black, the default), **Outline**, **Highlight** (the word being said turns yellow). Size, height, typeface and the words of every line can be changed.
- **Text**: titles you place by dragging on the video, and time by dragging on the timeline.
- **Fonts**: captions and titles share 15 typefaces (`OverlayFont`). Montserrat, Poppins, Bebas Neue and Anton are bundled under the SIL Open Font License (`Resources/Fonts`, listed in `UIAppFonts`); the rest come with iOS. To drop one, delete its enum case and file. Saved edits that used it fall back to Rounded.
- **Overlay**: a video or picture shown on top of yours, for example a screen recording or a screenshot. Pick it from Photos or Files, tap **Paste** for a picture on the clipboard (it shows for 3 seconds, drag its end for longer; `StillClip` turns it into a silent video), or tap **Record** to film it on the spot (a plain camera, no script; the take goes only into this edit, not into Recordings). It has its own row above the video in the timeline: drag to move it in time, drag its ends to trim. On the video, drag to place and pinch to resize; **Fit**, **Fill** and **Small** are shortcuts. **In** and **Out** pick how it arrives and leaves: Fade, Pop, Blur, Rise, Drop, Slide or Zoom, half a second on a spring curve (`ClipAnimation.pose`, drawn by the compositor, so the export matches). Each end can also play a sound effect: Pop, Bubble, Whoosh, Swish, Click or Ding. Picking an animation picks a fitting sound, and the same menu changes or removes it. The sounds are synthesized by `SoundLibrary` (no audio files shipped) and mixed in by `ClipComposer`. Its sound is off until you raise it. It is drawn over your video and under titles and captions.
- **Music**: an audio file from Files, looped under your voice, with volumes and a fade out.

How it is put together: `ClipComposer` turns the edit into an `AVMutableComposition` (cuts, speed, music, one extra video track per overlay clip), an `AVAudioMix` (volumes, fade) and, when the frame shape changes, an overlay clip is used or text is burned in, a video composition drawn by `CanvasCompositor` (Core Image). The preview shows captions and titles as views so they can be dragged; the export draws the same images (`OverlayPainter`) into the frames.

### Scroll

`Teleprompter` (pure Swift, unit tested) is a clock, not a timer: it stores where the scroll was when play started and the pace in points per second, and the view asks it for the offset on every frame through `TimelineView`. No per-frame state updates, so the motion is as smooth as the display. Pace in points per second = wpm ÷ 60 × script height ÷ word count, so a given wpm means the same at any text size. Pausing, dragging, changing speed or resizing the text re-bases the clock at the current position, so nothing jumps.

An earlier version followed your voice with speech recognition; it was dropped because on-device recognition was too inaccurate to trust while filming.

### Recording pipeline

One `AVCaptureSession` with video and audio data outputs feeding an `AVAssetWriter` while recording, so starting and stopping a clip never touches the running session or preview.

## Build

Needs Xcode 26+ and `brew install xcodegen`. Camera and microphone only work on a real iPhone; the simulator shows the script UI over a black background, and the editor on a generated sample clip.

```sh
make build   # simulator build, checks the code compiles
make test    # unit tests: scroll clock, edit model, pause detection, caption grouping, a real export
make run     # install + launch on the iPhone 17 simulator
make device  # build, install and launch on the connected iPhone (no debugger)
make open    # open the Xcode project
```

Signing is automatic with the team in `project.yml` (`DEVELOPMENT_TEAM`).

Debug builds on the simulator can seed a sample script and jump into the recorder:

```sh
SIMCTL_CHILD_PROMPTER_SAMPLE=1 SIMCTL_CHILD_PROMPTER_OPEN=recorder xcrun simctl launch booted com.alisamadi.prompter
```

They can also make a sample clip (a drawn face with three bursts of sound) and open the recordings grid, one recording, or the editor on a given panel:

```sh
SIMCTL_CHILD_PROMPTER_OPEN=recordings xcrun simctl launch booted com.alisamadi.prompter   # or recording, editor
SIMCTL_CHILD_PROMPTER_OPEN=editor SIMCTL_CHILD_PROMPTER_TOOL=captions xcrun simctl launch booted com.alisamadi.prompter
# PROMPTER_TOOL: pauses, speed, aspect, captions, text, overlay, music
```

The iOS 27 simulator refuses to play any video composition in a player layer, so there the editor frames the preview with plain views (`EditorModel.plainPreview`). An overlay clip shows there as a still. Captions in the simulator are stand-in lines. Export is the real pipeline everywhere.

## Layout

```
Prompter/
  App/          PrompterApp (entry), RootView (tabs: Scripts, Recordings)
  Models/       Script, Recording (SwiftData), EditProject (the edit, pure and Codable), UndoStack, PrompterSettings
  Services/     Recording: CaptureService, SampleBufferRouter, RecordingWriter, Teleprompter (the scroll clock), PermissionService
                Library: RecordingStore (files in Application Support), PhotoSaver, RecordingExporter
                Editing: SourceMedia, ClipComposer, CanvasCompositor, OverlayPainter, ClipExporter, SilenceDetector,
                CaptionTranscriber, CaptionGrouping, ScrubMomentum (timeline glide), SampleClip (debug)
  ViewModels/   RecorderViewModel, EditorModel (player, undo, every edit), ExportFlow (Save to Photos and Share)
  Views/        Scripts, Recorder, Recordings (grid, detail), Editor (preview, timeline, panels), Settings
  Resources/    Info.plist, entitlements, asset catalog, Fonts (four OFL faces with their licences)
PrompterTests/  Teleprompter, EditProject, UndoStack, SilenceDetector, CaptionGrouping, ClipComposer (with export), overlay clips, fonts, ScrubMomentum
tools/make-icon.swift   renders the app icon (make icon)
```

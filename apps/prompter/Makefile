# Prompter (native iOS)
SIM := platform=iOS Simulator,name=iPhone 17,OS=27.0

.PHONY: project icon build test run device open clean

project:
	xcodegen generate

icon:
	swift tools/make-icon.swift Prompter/Resources/Assets.xcassets/AppIcon.appiconset

# Debug build for the simulator. The simulator has no camera, microphone or speech recognition,
# so recording is device-only. Recordings and the editor run on a generated sample clip (PROMPTER_OPEN=editor).
build: project
	xcodebuild -project Prompter.xcodeproj -scheme Prompter -configuration Debug -destination '$(SIM)' -derivedDataPath build build | grep -E "error:|warning:|BUILD" || true

# Unit tests: scroll, edit model, pause detection, caption grouping, composer.
test: project
	xcodebuild -project Prompter.xcodeproj -scheme Prompter -destination '$(SIM)' -derivedDataPath build -only-testing:PrompterTests test | grep -E "error:|Test Suite|Executed|passed|failed|BUILD" || true

# Build, then install + launch on the booted simulator.
run: build
	xcrun simctl boot "iPhone 17" 2>/dev/null || true
	open -a Simulator
	xcrun simctl install booted build/Build/Products/Debug-iphonesimulator/Prompter.app
	xcrun simctl launch booted com.alisamadi.prompter

# Build, install and launch on the connected iPhone (no debugger attached).
DEVICE := $(shell xcrun devicectl list devices 2>/dev/null | grep physical | grep -oE '[0-9A-F]{8}-[0-9A-F]{16}' | head -1)
device: project
	xcodebuild -project Prompter.xcodeproj -scheme Prompter -configuration Debug -destination 'id=$(DEVICE)' -derivedDataPath build-device -allowProvisioningUpdates build | grep -E "error:|warning:|BUILD" || true
	xcrun devicectl device install app --device $(DEVICE) build-device/Build/Products/Debug-iphoneos/Prompter.app
	xcrun devicectl device process launch --terminate-existing --device $(DEVICE) com.alisamadi.prompter

# Open in Xcode to run on a real iPhone (camera, mic and speech only work on device).
open: project
	open Prompter.xcodeproj

clean:
	rm -rf build

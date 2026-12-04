// screenrec.swift: record the main display WITHOUT the pointer, until SIGINT.
// Runs in the guest (macOS 15+), launched through cua-spacesd so it inherits
// spacesd's Screen Recording grant. render.py draws a synthetic cursor instead.
// Build: swiftc -O screenrec.swift -o screenrec   Usage: ./screenrec out.mov
import Foundation
import ScreenCaptureKit
import AVFoundation
import AppKit

final class Rec: NSObject, SCRecordingOutputDelegate, SCStreamDelegate {
  var stream: SCStream?
  var done = DispatchSemaphore(value: 0)
  func recordingOutputDidFinishRecording(_ o: SCRecordingOutput) { done.signal() }
  func recordingOutput(_ o: SCRecordingOutput, didFailWithError e: Error) {
    FileHandle.standardError.write("record failed: \(e)\n".data(using: .utf8)!); done.signal()
  }
  func stream(_ s: SCStream, didStopWithError e: Error) {
    FileHandle.standardError.write("stream stopped: \(e)\n".data(using: .utf8)!); done.signal()
  }
}

let out = URL(fileURLWithPath: CommandLine.arguments[1])
try? FileManager.default.removeItem(at: out)
let rec = Rec()
let q = DispatchQueue(label: "rec")
var stream: SCStream!

// Completion-handler APIs only: no async top level, so the signal source can run.
SCShareableContent.getExcludingDesktopWindows(false, onScreenWindowsOnly: true) { content, err in
  guard let display = content?.displays.first else { fatalError("no display: \(String(describing: err))") }
  let filter = SCContentFilter(display: display, excludingWindows: [])
  let cfg = SCStreamConfiguration()
  let scale = Int(filter.pointPixelScale)
  cfg.width = display.width * scale
  cfg.height = display.height * scale
  cfg.showsCursor = false
  cfg.minimumFrameInterval = CMTime(value: 1, timescale: 60)
  cfg.queueDepth = 6
  stream = SCStream(filter: filter, configuration: cfg, delegate: rec)
  let rcfg = SCRecordingOutputConfiguration()
  rcfg.outputURL = out
  rcfg.outputFileType = .mov
  rcfg.videoCodecType = .h264
  do { try stream.addRecordingOutput(SCRecordingOutput(configuration: rcfg, delegate: rec)) }
  catch { fatalError("addRecordingOutput: \(error)") }
  stream.startCapture { e in
    if let e { fatalError("startCapture: \(e)") }
    print("started \(cfg.width)x\(cfg.height) at \(Date().timeIntervalSince1970)"); fflush(stdout)
  }
}

signal(SIGINT, SIG_IGN)
signal(SIGTERM, SIG_IGN)
var sources: [DispatchSourceSignal] = []
for sig in [SIGINT, SIGTERM] {
  let src = DispatchSource.makeSignalSource(signal: sig, queue: q)
  src.setEventHandler {
    stream?.stopCapture { _ in
      _ = rec.done.wait(timeout: .now() + 10)
      print("stopped at \(Date().timeIntervalSince1970)"); fflush(stdout)
      exit(0)
    }
  }
  src.resume()
  sources.append(src)
}
// ScreenCaptureKit adds a menu-bar status item, which needs an AppKit main run loop.
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
app.run()

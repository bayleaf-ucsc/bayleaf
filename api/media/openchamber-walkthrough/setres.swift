// setres.swift: list display modes, or switch the main display to WIDTH HEIGHT.
// The first matching mode wins, and the HiDPI (2x) mode is listed first, so on
// a 2560x1440 virtual display "setres 1280 720" gives 1280x720 points at 2x.
// Build in the guest: swiftc -O setres.swift -o setres
import CoreGraphics
let d = CGMainDisplayID()
let opts = [kCGDisplayShowDuplicateLowResolutionModes: true] as CFDictionary
let modes = CGDisplayCopyAllDisplayModes(d, opts) as! [CGDisplayMode]
let args = CommandLine.arguments
for m in modes { print(m.width, m.height, m.pixelWidth, m.pixelHeight, m.refreshRate) }
if args.count == 3, let w = Int(args[1]), let h = Int(args[2]),
   let m = modes.first(where: { $0.width == w && $0.height == h }) {
  var cfg: CGDisplayConfigRef?
  CGBeginDisplayConfiguration(&cfg)
  CGConfigureDisplayWithDisplayMode(cfg, d, m, nil)
  print("set:", CGCompleteDisplayConfiguration(cfg, .permanently).rawValue)
}

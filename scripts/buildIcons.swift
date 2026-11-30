// Draws the app icon and splash art: a bold A whose crossbar is a blank, in
// the gallows icon's colors (the fleet's orange, and its white-ringed blank).
// Writes assets/images/icon-light.png and icon-dark.png (opaque 1024px
// squares on #FAFAFA and #050505, no alpha channel, as the App Store wants)
// and splash-light.png and splash-dark.png (the same art on transparency;
// expo-splash-screen paints the two colors behind it). Then Android's two
// adaptive icon layers, on transparency over app.json's #050505:
// android-icon-foreground.png, and android-icon-monochrome.png, the one-color
// layer Android 13 and later tint for themed icons (white here; only its alpha
// counts).
//
// Run with `npm run icons` (macOS: CoreGraphics, no dependencies).

import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let size = 1024
let orange = (0xF9, 0x73, 0x16)
let ring = (0xE5, 0xE7, 0xEB)
let blank = (0x11, 0x11, 0x11)

// Geometry on the 1024 canvas, y down. The A's stroke is 175 (the gallows'
// was 100). Its outer edges fill 140...884 both ways, and the crossbar sits
// low enough that the triangle inside the A stays open at 29pt.
let stroke: CGFloat = 175
let apex = CGPoint(x: 512, y: 227.5)
let leftFoot = CGPoint(x: 227.5, y: 796.5)
let rightFoot = CGPoint(x: 796.5, y: 796.5)
let bar = CGRect(x: 264, y: 604, width: 496, height: 98)
let barRing: CGFloat = 28

// Android shows the middle 72dp of a 108dp layer, masked to a shape the
// launcher picks, and only promises the middle 66dp circle. Two thirds gives
// the A the framing it has on iOS, and 24 up brings its feet (its widest reach
// from the center) inside that circle.
let androidScale: CGFloat = 2.0 / 3.0
let androidRise: CGFloat = 24

enum Art { case full, android, monochrome }

func color(_ rgb: (Int, Int, Int)) -> CGColor {
  CGColor(
    srgbRed: CGFloat(rgb.0) / 255, green: CGFloat(rgb.1) / 255,
    blue: CGFloat(rgb.2) / 255, alpha: 1)
}

func render(_ art: Art = .full, background: (Int, Int, Int)?, to path: String) {
  let alpha: CGImageAlphaInfo = background == nil ? .premultipliedLast : .noneSkipLast
  guard
    let ctx = CGContext(
      data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
      space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: alpha.rawValue)
  else { fatalError("no context") }

  ctx.translateBy(x: 0, y: CGFloat(size))
  ctx.scaleBy(x: 1, y: -1)

  if let background {
    ctx.setFillColor(color(background))
    ctx.fill(CGRect(x: 0, y: 0, width: size, height: size))
  }

  if art != .full {
    let half = CGFloat(size) / 2
    ctx.translateBy(x: half, y: half - androidRise)
    ctx.scaleBy(x: androidScale, y: androidScale)
    ctx.translateBy(x: -half, y: -half)
  }

  let white = (0xFF, 0xFF, 0xFF)
  ctx.setStrokeColor(color(art == .monochrome ? white : orange))
  ctx.setLineWidth(stroke)
  ctx.setLineCap(.round)
  ctx.setLineJoin(.round)
  ctx.move(to: leftFoot)
  ctx.addLine(to: apex)
  ctx.addLine(to: rightFoot)
  ctx.strokePath()

  let pill = CGPath(
    roundedRect: bar, cornerWidth: bar.height / 2, cornerHeight: bar.height / 2,
    transform: nil)
  if art == .monochrome {
    // The blank as a bar of its own: its ring cut out of the A, its inside white.
    ctx.setBlendMode(.clear)
    let outside = bar.insetBy(dx: -barRing / 2, dy: -barRing / 2)
    ctx.addPath(CGPath(roundedRect: outside, cornerWidth: outside.height / 2, cornerHeight: outside.height / 2, transform: nil))
    ctx.fillPath()
    ctx.setBlendMode(.normal)
    let inside = bar.insetBy(dx: barRing / 2, dy: barRing / 2)
    ctx.addPath(CGPath(roundedRect: inside, cornerWidth: inside.height / 2, cornerHeight: inside.height / 2, transform: nil))
    ctx.setFillColor(color(white))
    ctx.fillPath()
  } else {
    ctx.addPath(pill)
    ctx.setFillColor(color(blank))
    ctx.fillPath()
    ctx.addPath(pill)
    ctx.setStrokeColor(color(ring))
    ctx.setLineWidth(barRing)
    ctx.strokePath()
  }

  guard let image = ctx.makeImage(),
    let dest = CGImageDestinationCreateWithURL(
      URL(fileURLWithPath: path) as CFURL, UTType.png.identifier as CFString, 1, nil)
  else { fatalError("can't write \(path)") }
  CGImageDestinationAddImage(dest, image, nil)
  guard CGImageDestinationFinalize(dest) else { fatalError("can't write \(path)") }
  print("wrote \(path)")
}

let dir = URL(fileURLWithPath: #filePath)
  .deletingLastPathComponent().deletingLastPathComponent()
  .appendingPathComponent("assets/images").path

render(background: (0xFA, 0xFA, 0xFA), to: "\(dir)/icon-light.png")
render(background: (0x05, 0x05, 0x05), to: "\(dir)/icon-dark.png")
render(background: nil, to: "\(dir)/splash-light.png")
render(background: nil, to: "\(dir)/splash-dark.png")
render(.android, background: nil, to: "\(dir)/android-icon-foreground.png")
render(.monochrome, background: nil, to: "\(dir)/android-icon-monochrome.png")

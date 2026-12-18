// uso: resize <entrada> <salida-sin-extensión> <ancho> <calidadJPG> <calidadAVIF>
// redimensiona a <ancho> en sRGB y escribe .jpg, .avif y .png (para que cwebp haga el .webp)
import Foundation
import ImageIO
import CoreGraphics
import UniformTypeIdentifiers
let a = CommandLine.arguments
let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: a[1]) as CFURL, nil)!
let img = CGImageSourceCreateImageAtIndex(src, 0, nil)!
// ancho y alto SIEMPRE pares: los AVIF impares de macOS salen en blanco en Chrome
let W = Int(a[3])! / 2 * 2, H = Int((Double(img.height) * Double(W) / Double(img.width) / 2).rounded()) * 2
let cs = CGColorSpace(name: CGColorSpace.sRGB)!
let ctx = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: 0, space: cs, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
ctx.interpolationQuality = .high
ctx.draw(img, in: CGRect(x: 0, y: 0, width: W, height: H))
let out = ctx.makeImage()!
func write(_ ext: String, _ type: String, _ q: Double?) {
  let d = CGImageDestinationCreateWithURL(URL(fileURLWithPath: a[2] + "." + ext) as CFURL, type as CFString, 1, nil)!
  var props: [CFString: Any] = [:]
  if let q = q { props[kCGImageDestinationLossyCompressionQuality] = q }
  CGImageDestinationAddImage(d, out, props as CFDictionary)
  if !CGImageDestinationFinalize(d) { print("falló", ext) }
}
write("jpg", "public.jpeg", Double(a[4])!)
write("avif", "public.avif", Double(a[5])!)
write("png", "public.png", nil)
print(W, H)

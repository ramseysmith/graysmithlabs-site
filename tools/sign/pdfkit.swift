// Apple's own PDF engine, as a second opinion on what the signer wrote.
//   swift pdfkit.swift lock <in.pdf> <out dir>     writes password.pdf and locked.pdf
//   swift pdfkit.swift draw <in.pdf> <out prefix>  prints the page count, writes <prefix>-N.png
import AppKit
import PDFKit
let a = CommandLine.arguments
guard let doc = PDFDocument(url: URL(fileURLWithPath: a[2])) else { print("unreadable"); exit(1) }
if a[1] == "lock" {
  doc.write(toFile: a[3] + "/password.pdf", withOptions: [.ownerPasswordOption: "o", .userPasswordOption: "u"])
  doc.write(toFile: a[3] + "/locked.pdf", withOptions: [.ownerPasswordOption: "o"])
} else {
  print(doc.pageCount)
  for i in 0..<doc.pageCount {
    let p = doc.page(at: i)!, b = p.bounds(for: .cropBox), turned = p.rotation % 180 != 0
    let image = p.thumbnail(of: NSSize(width: turned ? b.height : b.width, height: turned ? b.width : b.height), for: .cropBox)
    let png = NSBitmapImageRep(data: image.tiffRepresentation!)!.representation(using: .png, properties: [:])!
    try! png.write(to: URL(fileURLWithPath: "\(a[3])-\(i + 1).png"))
  }
}

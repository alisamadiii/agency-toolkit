import Foundation

nonisolated enum MapsLinkError: LocalizedError {
  case notGoogleLink
  case noPlaceInLink
  case notFound
  case deadShareLink

  var errorDescription: String? {
    switch self {
    case .notGoogleLink: "That isn't a Google Maps link."
    case .noPlaceInLink: "That link doesn't point at a business. Use Share on the business in Google Maps."
    case .notFound: "Couldn't find that place from the link."
    case .deadShareLink: "Google says this share link isn't available. Copy a fresh one from Google Maps."
    }
  }
}

/// Turns a pasted Google Maps link (share link or full URL) into a Places result.
/// Maps links rarely carry the place ID, so the name and pin are read from the URL
/// and matched with a Places text search around that pin.
nonisolated enum MapsLinkResolver {
  private static let shortHosts = ["maps.app.goo.gl", "goo.gl", "g.co", "share.google", "g.page"]

  static func resolve(_ text: String) async throws -> PlaceResult {
    guard var url = parse(text) else { throw MapsLinkError.notGoogleLink }
    if let id = placeID(in: url) { return try await PlacesService.details(placeID: id) }

    if isShortLink(url) {
      url = try await expand(url)
      if let id = placeID(in: url) { return try await PlacesService.details(placeID: id) }
    }

    guard let hint = hint(from: url) else { throw MapsLinkError.noPlaceInLink }
    guard let place = try await PlacesService.search(hint.name, near: hint.pin).first else {
      throw MapsLinkError.notFound
    }
    return place
  }

  // MARK: - Parsing

  /// Google URL from pasted text; tolerates a missing scheme and surrounding share text.
  static func parse(_ text: String) -> URL? {
    let token = text.split(whereSeparator: \.isWhitespace)
      .first { token in
        let lower = token.lowercased()
        return ["goo.gl", "google.", "share.google", "g.co", "g.page"].contains { lower.contains($0) }
      }
      .map(String.init)
    guard let token else { return nil }
    let raw = token.contains("://") ? token : "https://\(token)"
    guard let url = URL(string: raw), let host = url.host?.lowercased() else { return nil }
    let isGoogle = host.contains("google.") || shortHosts.contains { host == $0 || host.hasSuffix(".\($0)") }
    return isGoogle ? url : nil
  }

  /// Place ID carried in the URL itself, if any.
  static func placeID(in url: URL) -> String? {
    if let id = ReviewLink.placeID(from: url) { return id }
    let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
    for name in ["placeid", "place_id", "query_place_id"] {
      if let value = items.first(where: { $0.name == name })?.value, !value.isEmpty { return value }
    }
    if let q = items.first(where: { $0.name == "q" })?.value, q.hasPrefix("place_id:") {
      return String(q.dropFirst("place_id:".count))
    }
    return nil
  }

  /// Business name plus the pin's coordinate, read from an expanded Maps URL.
  static func hint(from url: URL) -> (name: String, pin: Coordinate?)? {
    let string = url.absoluteString
    var name: String?
    let parts = url.path.split(separator: "/")
    if let index = parts.firstIndex(of: "place"), index + 1 < parts.count {
      name = decode(String(parts[index + 1]))
    }
    if name == nil || name?.isEmpty == true {
      let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
      name = items.first { $0.name == "q" || $0.name == "query" }?.value.map(decode)
    }
    guard let name, !name.isEmpty else { return nil }
    return (name, pin(in: string))
  }

  /// `!3d<lat>!4d<lng>` is the business pin; `@lat,lng` is only the map's center.
  private static func pin(in string: String) -> Coordinate? {
    if let match = string.firstMatch(of: #/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/#),
       let lat = Double(match.1), let lng = Double(match.2) {
      return Coordinate(lat: lat, lng: lng)
    }
    if let match = string.firstMatch(of: #/@(-?\d+\.\d+),(-?\d+\.\d+)/#),
       let lat = Double(match.1), let lng = Double(match.2) {
      return Coordinate(lat: lat, lng: lng)
    }
    return nil
  }

  private static func decode(_ text: String) -> String {
    let spaced = text.replacingOccurrences(of: "+", with: " ")
    return (spaced.removingPercentEncoding ?? spaced).trimmingCharacters(in: .whitespaces)
  }

  // MARK: - Short links

  private static func isShortLink(_ url: URL) -> Bool {
    let host = url.host?.lowercased() ?? ""
    if host == "goo.gl" { return url.path.hasPrefix("/maps") }
    return shortHosts.contains(host)
  }

  /// Follows the redirects and returns where the link lands.
  private static func expand(_ url: URL) async throws -> URL {
    var request = URLRequest(url: url)
    request.timeoutInterval = 15
    let (_, response) = try await URLSession.shared.data(for: request)
    guard var final = response.url else { throw MapsLinkError.noPlaceInLink }
    // A bad or expired share.google id stops at share.google/error or google.com/share.google?q=<id>.
    if final.host?.lowercased() == "share.google" || final.path.contains("share.google") {
      throw MapsLinkError.deadShareLink
    }
    // EU cookie wall: the real Maps URL rides along in `continue`.
    if final.host?.lowercased() == "consent.google.com",
       let next = URLComponents(url: final, resolvingAgainstBaseURL: false)?
         .queryItems?.first(where: { $0.name == "continue" })?.value,
       let nextURL = URL(string: next) {
      final = nextURL
    }
    return final
  }
}

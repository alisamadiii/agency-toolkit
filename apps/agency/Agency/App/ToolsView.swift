import SwiftUI

/// Every tool on the home list. New tools add a case here and a destination below.
enum Tool: Hashable {
  case reviewCards
  case smartRoute
  case localRank
  case nfc
}

/// Root screen: one row per tool.
/// All navigation destinations are registered here, on the root stack, so value-based
/// links deeper in the app (e.g. a business row) always resolve.
struct ToolsView: View {
  @State private var showSettings = false
  @State private var leadSync = LeadSync()
  @State private var router = Router()
  #if DEBUG
  @State private var debugSite: ClientSite?
  #endif

  var body: some View {
    NavigationStack(path: $router.path) {
      List {
        Section {
          NavigationLink(value: Tool.reviewCards) {
            ToolRow(
              title: "Leads",
              subtitle: "Lead Tracker, status and NFC review cards",
              symbol: "wave.3.right.circle.fill",
              tint: .blue
            )
          }
          NavigationLink(value: Tool.smartRoute) {
            ToolRow(
              title: "Smart Route",
              subtitle: "Plan and drive lead visits",
              symbol: "point.topleft.down.to.point.bottomright.curvepath.fill",
              tint: .green
            )
          }
          NavigationLink(value: Tool.localRank) {
            ToolRow(
              title: "Local Rank",
              subtitle: "Where a business ranks on Google around its shop",
              symbol: "mappin.and.ellipse",
              tint: .purple
            )
          }
          NavigationLink(value: Tool.nfc) {
            ToolRow(
              title: "NFC Cards",
              subtitle: "Verify or write any NFC card",
              symbol: "sensor.tag.radiowaves.forward.fill",
              tint: .orange
            )
          }
        } footer: {
          Text("More tools will show up here as they are built.")
        }
      }
      .navigationTitle("Agency")
      .navigationDestination(for: Tool.self) { tool in
        switch tool {
        case .reviewCards: BusinessListView()
        case .smartRoute: RouteListView()
        case .localRank: RankHomeView()
        case .nfc: NFCToolView()
        }
      }
      .navigationDestination(for: Business.self) { business in
        BusinessDetailView(business: business)
      }
      .navigationDestination(for: RouteRef.self) { ref in
        RouteMapView(ref: ref)
      }
      .navigationDestination(for: RankBusinessRef.self) { ref in
        RankHistoryView(ref: ref)
      }
      .navigationDestination(for: RankRef.self) { ref in
        RankScanView(ref: ref)
      }
      .toolbar {
        ToolbarItem(placement: .topBarTrailing) {
          Button {
            showSettings = true
          } label: {
            Image(systemName: "gearshape")
          }
          .accessibilityLabel("Settings")
        }
      }
      .sheet(isPresented: $showSettings) {
        SettingsView()
      }
    }
    .environment(leadSync)
    .environment(router)
    #if DEBUG
    // `SIMCTL_CHILD_AGENCY_SITE=<placeId>` opens that lead's client website on launch.
    // `SIMCTL_CHILD_AGENCY_RANK_SCAN=<scan uuid>` opens that saved Local Rank scan.
    .task {
      let env = ProcessInfo.processInfo.environment
      if let placeID = env["AGENCY_SITE"] {
        debugSite = await SiteCache.shared.site(for: placeID)
      }
      if env["AGENCY_OPEN"] == "localRank", let id = env["AGENCY_RANK_SCAN"],
         let scan = try? await RankStore.fetchScan(id) {
        router.path.append(RankRef.saved(scan))
      }
      // `SIMCTL_CHILD_AGENCY_RANK_BUSINESS=<placeId>` opens that lead's scan history;
      // `SIMCTL_CHILD_AGENCY_RANK_NEW='<placeId>|<keyword>'` runs a new scan (grid from Settings,
      // or `AGENCY_RANK_GRID=3`).
      if env["AGENCY_OPEN"] == "localRank",
         let placeID = env["AGENCY_RANK_BUSINESS"] ?? env["AGENCY_RANK_NEW"]?.split(separator: "|").first.map(String.init),
         let lead = try? await RoutePlanner.candidates().first(where: { $0.placeID == placeID }) {
        if let spec = env["AGENCY_RANK_NEW"], let keyword = spec.split(separator: "|").last, spec.contains("|") {
          router.path.append(RankRef.live(ScanRequest(
            placeID: lead.placeID, name: lead.name, keyword: String(keyword),
            gridSize: env["AGENCY_RANK_GRID"].flatMap(Int.init) ?? RankSettings.gridSize,
            spacingMeters: RankSettings.spacingMeters, center: Coordinate(lat: lead.lat, lng: lead.lng)
          )))
        } else {
          router.path.append(RankBusinessRef(placeID: lead.placeID, name: lead.name))
        }
      }
    }
    .fullScreenCover(item: $debugSite) { ClientSiteView(site: $0) }
    #endif
    .onAppear {
      #if DEBUG
      // Simulator screenshots: `SIMCTL_CHILD_AGENCY_OPEN=reviewCards|smartRoute|localRank|nfc`
      // and `SIMCTL_CHILD_AGENCY_ROUTE=<route uuid>` to open a route's map.
      let env = ProcessInfo.processInfo.environment
      guard router.path.isEmpty else { return }
      switch env["AGENCY_OPEN"] {
      case "reviewCards": router.path.append(Tool.reviewCards)
      case "nfc": router.path.append(Tool.nfc)
      case "localRank": router.path.append(Tool.localRank)
      case "smartRoute":
        router.path.append(Tool.smartRoute)
        if let id = env["AGENCY_ROUTE"] { router.path.append(RouteRef(id: id, name: "Route")) }
      default: break
      }
      #endif
    }
  }
}

private struct ToolRow: View {
  let title: String
  let subtitle: String
  let symbol: String
  let tint: Color

  var body: some View {
    Label {
      VStack(alignment: .leading, spacing: 2) {
        Text(title)
        Text(subtitle)
          .font(.subheadline)
          .foregroundStyle(.secondary)
      }
    } icon: {
      Image(systemName: symbol)
        .font(.title2)
        .foregroundStyle(tint)
    }
    .padding(.vertical, 4)
  }
}

#Preview {
  ToolsView()
    .modelContainer(for: [Business.self, NFCCard.self], inMemory: true)
}

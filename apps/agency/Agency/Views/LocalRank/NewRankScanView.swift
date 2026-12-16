import SwiftUI

/// Pick a business and a keyword, check the grid, then scan. The scan screen runs it.
struct NewRankScanView: View {
  /// Preselected business (from its history screen); nil shows the picker.
  let business: RankBusinessRef?
  let onStart: (ScanRequest) -> Void

  @Environment(\.dismiss) private var dismiss
  @State private var candidates: [RouteCandidate] = []
  @State private var selected: RouteCandidate?
  @State private var keyword = ""
  @State private var recentKeywords: [String] = []
  @AppStorage(RankSettings.gridSizeKey) private var gridSize = RankSettings.defaultGridSize
  @AppStorage(RankSettings.spacingMetersKey) private var spacingMeters = RankSettings.defaultSpacingMeters
  @State private var isLoading = true
  @State private var error: String?
  @FocusState private var keywordFocused: Bool

  private var cleanKeyword: String { RankService.normalizedKeyword(keyword) }
  private var stripped: Bool { cleanKeyword != keyword.trimmingCharacters(in: .whitespacesAndNewlines) }
  private var pointCount: Int { gridSize * gridSize }
  private var canScan: Bool { selected != nil && !cleanKeyword.isEmpty && !isLoading }

  var body: some View {
    NavigationStack {
      Form {
        Section {
          NavigationLink {
            BusinessPickerView(candidates: candidates, selected: $selected)
          } label: {
            if let selected {
              CandidateRow(lead: selected)
            } else {
              Text("Choose a business")
                .foregroundStyle(isLoading ? .tertiary : .secondary)
            }
          }
          .disabled(isLoading || business != nil)
        } header: {
          Text("Business")
        } footer: {
          if let error { Text(error).foregroundStyle(.red) }
        }

        Section {
          TextField("barber, dentist, taco…", text: $keyword)
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .focused($keywordFocused)
            .submitLabel(.done)
          if !recentKeywords.isEmpty {
            ScrollView(.horizontal) {
              HStack(spacing: 8) {
                ForEach(recentKeywords, id: \.self) { recent in
                  Button(recent) { keyword = recent }
                    .buttonStyle(.bordered)
                    .buttonBorderShape(.capsule)
                    .tint(recent == cleanKeyword ? .accentColor : .secondary)
                }
              }
              .padding(.vertical, 2)
            }
            .scrollIndicators(.hidden)
            .listRowInsets(EdgeInsets(top: 6, leading: 16, bottom: 6, trailing: 16))
          }
        } header: {
          Text("Keyword")
        } footer: {
          if stripped {
            Text("“near me” is dropped: Google would rank around your phone, not the grid. Searching “\(cleanKeyword)”.")
          } else {
            Text("What a customer would type. Each grid point searches it as if standing there.")
          }
        }

        Section {
          Picker("Grid", selection: $gridSize) {
            ForEach(RankService.gridSizes, id: \.self) { Text("\($0)×\($0)").tag($0) }
          }
          .pickerStyle(.segmented)
          Picker("Spacing", selection: $spacingMeters) {
            ForEach(RankService.spacingOptions, id: \.meters) { Text($0.label).tag($0.meters) }
          }
          .pickerStyle(.segmented)
        } header: {
          Text("Grid")
        } footer: {
          Text("\(pointCount) searches, up to \((Double(pointCount) * RankService.maxCostPerCall).formatted(.currency(code: "USD"))) on the Google key. Covers about \(coverage) across.")
        }
      }
      .navigationTitle("New Scan")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) {
          Button("Cancel") { dismiss() }
        }
        ToolbarItem(placement: .confirmationAction) {
          Button("Scan") { start() }
            .disabled(!canScan)
        }
      }
      .task { await load() }
    }
  }

  /// "2 mi" for a 5×5 grid at ½ mi spacing.
  private var coverage: String {
    let meters = Double(spacingMeters * (gridSize - 1))
    return Measurement(value: meters, unit: UnitLength.meters)
      .converted(to: .miles)
      .formatted(.measurement(width: .abbreviated, usage: .asProvided, numberFormatStyle: .number.precision(.fractionLength(0...1))))
  }

  private func load() async {
    defer { isLoading = false }
    do {
      async let leads = RoutePlanner.candidates()
      async let keywords = RankStore.recentKeywords()
      let (loadedLeads, loadedKeywords) = try await (leads, keywords)
      candidates = loadedLeads
      recentKeywords = loadedKeywords
      if let business {
        selected = loadedLeads.first { $0.placeID == business.placeID }
        if selected == nil { error = "\(business.name) is hidden or gone from Lead Tracker." }
        keywordFocused = true
      }
    } catch {
      self.error = error.localizedDescription
    }
  }

  private func start() {
    guard let selected else { return }
    let request = ScanRequest(
      placeID: selected.placeID, name: selected.name, keyword: cleanKeyword,
      gridSize: gridSize, spacingMeters: spacingMeters,
      center: Coordinate(lat: selected.lat, lng: selected.lng)
    )
    dismiss()
    onStart(request)
  }
}

/// Single-select lead list with search and a status filter.
private struct BusinessPickerView: View {
  let candidates: [RouteCandidate]
  @Binding var selected: RouteCandidate?

  @Environment(\.dismiss) private var dismiss
  @State private var search = ""
  @State private var statusFilter: LeadStatus?

  private var filtered: [RouteCandidate] {
    let needle = search.trimmingCharacters(in: .whitespaces)
    return candidates.filter { lead in
      if let statusFilter, lead.leadStatus != statusFilter { return false }
      guard !needle.isEmpty else { return true }
      return lead.name.localizedCaseInsensitiveContains(needle)
        || (lead.address?.localizedCaseInsensitiveContains(needle) ?? false)
        || lead.category.localizedCaseInsensitiveContains(needle)
    }
  }

  var body: some View {
    List {
      ForEach(filtered) { lead in
        Button {
          selected = lead
          dismiss()
        } label: {
          HStack {
            CandidateRow(lead: lead)
            if lead.placeID == selected?.placeID {
              Image(systemName: "checkmark").foregroundStyle(.tint)
            }
          }
        }
        .foregroundStyle(.primary)
      }
    }
    .overlay {
      if filtered.isEmpty {
        ContentUnavailableView.search(text: search)
      }
    }
    .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search leads")
    .navigationTitle("Business")
    .navigationBarTitleDisplayMode(.inline)
    .toolbar {
      ToolbarItem(placement: .topBarTrailing) {
        LeadStatusFilterMenu(statusFilter: $statusFilter)
      }
    }
  }
}

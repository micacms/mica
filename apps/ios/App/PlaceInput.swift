import MapKit
import MicaContent
import SwiftUI

/// A place on a still map. A tap opens the map to move it.
struct PlaceInput: View {
    let editor: Editor
    let node: Node
    let label: String
    var help: String?
    @State private var opens = false
    @Environment(\.looksForPlace) private var looks
    @Environment(\.photoHasNoPlace) private var photoHasNoPlace
    @Environment(\.isTitled) private var isTitled

    private var place: CLLocationCoordinate2D? {
        node.latitude.flatMap { latitude in node.longitude.map { CLLocationCoordinate2D(latitude: latitude, longitude: $0) } }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button {
                hideKeyboard()
                opens = true
            } label: {
                if let place {
                    Field(label: isTitled ? nil : label) {
                        Map(initialPosition: .region(.init(center: place, latitudinalMeters: 600, longitudinalMeters: 600)), interactionModes: []) {
                            Pin(place: place)
                        }
                        .id("\(place.latitude) \(place.longitude)").allowsHitTesting(false).frame(height: 170).clipShape(.rect(cornerRadius: 12))
                        .padding(.horizontal, isTitled ? -8 : 0)
                    }.contentShape(.rect)
                } else {
                    Label(isTitled ? "Choose a place" : "\(label): choose a place", systemImage: "mappin.and.ellipse")
                }
            }
            .accessibilityLabel(Text(verbatim: label))
            if place == nil, photoHasNoPlace { Help("The photo does not say where it was taken.") }
            if let place, let blur = Whereabouts.shared.blur(of: Place(place)) {
                Help("The location can be wrong by \(EntrySearch.words(blur)). Tap the map to correct it.")
            }
            if editor.fromPhoto.contains(node.id) { PhotoHint() }
            if let issue = node.issue { Issue(text: issue) }
            if let help { Help(verbatim: help) }
        }
        .sheet(isPresented: $opens) { PlaceSheet(editor: editor, node: node, label: label, place: place) }
        if place == nil, !node.locked {
            if looks == true {
                HStack(spacing: 12) {
                    ProgressView()
                    Text("Looking for your location…").foregroundStyle(Color.inkSubtle)
                }
            } else {
                HereButton { here in editor.setPlace(node, latitude: here.coordinate.latitude, longitude: here.coordinate.longitude) }
            }
            if looks == false, let problem = Whereabouts.shared.problem { LocationProblem(problem: problem) }
        }
    }
}

extension EnvironmentValues {
    /// The phone looks for the place of a new entry; false when it has finished, and nil when nobody asked.
    @Entry var looksForPlace: Bool?
    /// The new entry started with a photo that has no place.
    @Entry var photoHasNoPlace = false
}

struct Pin: MapContent {
    let place: CLLocationCoordinate2D
    var body: some MapContent {
        Annotation(coordinate: place, anchor: .bottom) {
            Image(systemName: "mappin").font(.title3.weight(.semibold)).foregroundStyle(Color.onMalachite).frame(width: 34, height: 34).background(
                Color.malachite, in: .circle)
        } label: {
            Text(verbatim: "")
        }
    }
}

/// The map with a search for an address. Done writes the place.
private struct PlaceSheet: View {
    let editor: Editor
    let node: Node
    let label: String
    @State var place: CLLocationCoordinate2D?
    @State private var camera = MapCameraPosition.automatic
    @State private var search = ""
    @State private var found: [MKMapItem] = []
    @State private var isEmpty = false
    @State private var searches = false
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            MapReader { map in
                Map(position: $camera) { if let place { Pin(place: place) } }
                    .onTapGesture { point in if let new = map.convert(point, from: .local) { place = new } }
            }
            .overlay {
                if !found.isEmpty {
                    ListPage(title: label) {
                        ForEach(found, id: \.self) { item in
                            Button {
                                hideKeyboard()
                                choose(item.location.coordinate)
                                found = []
                            } label: {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(verbatim: item.name ?? "").foregroundStyle(Color.ink)
                                    if let address = item.address?.fullAddress { Text(verbatim: address).font(.subheadline).foregroundStyle(Color.inkSubtle) }
                                }.multilineTextAlignment(.leading)
                            }
                        }
                    }
                }
            }
            .safeAreaBar(edge: .bottom) {
                if found.isEmpty {
                    VStack(spacing: 8) {
                        Text(isEmpty ? "Nothing found" : "Tap the map to move the place.")
                            .font(.subheadline).padding(.horizontal, 16).padding(.vertical, 8).glassEffect()
                        HereButton { choose($0.coordinate) }.buttonStyle(.glass).controlSize(.large)
                    }.padding(.bottom, 8)
                }
            }
            .searchable(text: $search, isPresented: $searches, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search for an address")
            .autocorrectionDisabled()
            .onSubmit(of: .search) { find() }
            .navigationTitle(label).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", role: .cancel) { dismiss() } }
                if !node.required, node.latitude != nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("Remove the place", systemImage: "trash") {
                            editor.set(node, nil)
                            dismiss()
                        }
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") {
                        if let place { editor.setPlace(node, latitude: place.latitude, longitude: place.longitude) }
                        dismiss()
                    }.disabled(place == nil)
                }
            }
        }
        .tint(Color.malachite)
        .interactiveDismissDisabled(place.map { $0.latitude != node.latitude || $0.longitude != node.longitude } ?? false)
        .onAppear {
            if let place {
                camera = region(place)
            } else {
                camera = .region(.init(center: .init(latitude: 47.37, longitude: 8.54), latitudinalMeters: 200_000, longitudinalMeters: 200_000))
            }
        }
        .onChange(of: search) {
            isEmpty = false
            if search.isEmpty { found = [] }
        }
    }

    private func region(_ place: CLLocationCoordinate2D) -> MapCameraPosition { .region(.init(center: place, latitudinalMeters: 600, longitudinalMeters: 600)) }

    private func choose(_ new: CLLocationCoordinate2D) {
        place = new
        searches = false
        withAnimation { camera = region(new) }
    }

    private func find() {
        let request = MKLocalSearch.Request()
        request.naturalLanguageQuery = search
        if let place { request.region = .init(center: place, latitudinalMeters: 100_000, longitudinalMeters: 100_000) }
        Task {
            found = (try? await MKLocalSearch(request: request).start())?.mapItems ?? []
            isEmpty = found.isEmpty
            if found.count == 1 {
                choose(found[0].location.coordinate)
                found = []
            }
        }
    }
}

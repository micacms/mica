import MapKit
import MicaContent
import SwiftUI

/// A place on a still map. A tap opens the map to move it.
struct PlaceInput: View {
    let editor: Editor
    let node: Node
    let label: String
    @State private var opens = false
    @Environment(\.looksForPlace) private var looks
    @Environment(\.photoHasNoPlace) private var photoHasNoPlace

    private var place: CLLocationCoordinate2D? {
        node.latitude.flatMap { latitude in node.longitude.map { CLLocationCoordinate2D(latitude: latitude, longitude: $0) } }
    }

    var body: some View {
        Button {
            hideKeyboard()
            opens = true
        } label: {
            Group {
                if let place {
                    Map(initialPosition: .region(.init(center: place, latitudinalMeters: 600, longitudinalMeters: 600)), interactionModes: []) {
                        Pin(place: place)
                    }
                    .id("\(place.latitude) \(place.longitude)").allowsHitTesting(false)
                } else {
                    Titled("map-pin", "Choose a place").text(.strong).foregroundStyle(Color.ink).frame(maxWidth: .infinity, maxHeight: .infinity).background(
                        Color.surface)
                }
            }
            .frame(height: place == nil ? 56 : 180)
            .clipShape(.rect(cornerRadius: 10))
            .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.lineStrong) }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(verbatim: label))
        .sheet(isPresented: $opens) { PlaceSheet(editor: editor, node: node, label: label, place: place) }
        if place == nil, !node.locked {
            if photoHasNoPlace { Help("The photo does not say where it was taken.") }
            if looks == true {
                HStack(spacing: 8) {
                    ProgressView().controlSize(.small)
                    Help("Looking for your location…")
                }
            } else {
                HereButton(title: "Use my location") { here in
                    editor.setPlace(node, latitude: here.coordinate.latitude, longitude: here.coordinate.longitude)
                }
            }
            if looks == false, let problem = Whereabouts.shared.problem { LocationProblem(problem: problem) }
        } else if let place, let blur = Whereabouts.shared.blur(of: Place(place)) {
            Help("The location can be wrong by \(EntrySearch.words(blur)). Tap the map to correct it.")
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
            Icon("map-pin", 20).foregroundStyle(Color.onMalachite).padding(8).background(Color.malachite, in: .circle)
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
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Sheet {
            MapReader { map in
                Map(position: $camera) { if let place { Pin(place: place) } }
                    .onTapGesture { point in if let new = map.convert(point, from: .local) { place = new } }
            }
            .ignoresSafeArea(edges: .bottom)
            .safeAreaInset(edge: .top, spacing: 0) {
                VStack(alignment: .leading, spacing: 8) {
                    SearchInput(text: $search, prompt: "Search for an address").onSubmit { find() }
                    if isEmpty { Help("Nothing found") }
                    if found.isEmpty {
                        HereButton(title: "Use my location") { choose($0.coordinate) }
                        Help("Tap the map to move the place.")
                    } else {
                        Card {
                            ForEach(found.prefix(4), id: \.self) { item in
                                if item != found.first { Line() }
                                Button {
                                    hideKeyboard()
                                    choose(item.placemark.coordinate)
                                    found = []
                                } label: {
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(verbatim: item.name ?? "").text(.body).foregroundStyle(Color.ink)
                                        if let address = item.placemark.title { Help(verbatim: address) }
                                    }
                                    .multilineTextAlignment(.leading)
                                }
                                .buttonStyle(RowButton())
                            }
                        }
                    }
                }
                .padding(16).background(Color.ground)
            }
            .navigationTitle(label).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                if !node.required, node.latitude != nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("Clear") {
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
        .interactiveDismissDisabled()
        .onAppear {
            if let place {
                camera = region(place)
            } else {
                camera = .region(.init(center: .init(latitude: 47.37, longitude: 8.54), latitudinalMeters: 200_000, longitudinalMeters: 200_000))
            }
        }
        .onChange(of: search) {
            if search.isEmpty {
                found = []
                isEmpty = false
            }
        }
    }

    private func region(_ place: CLLocationCoordinate2D) -> MapCameraPosition { .region(.init(center: place, latitudinalMeters: 600, longitudinalMeters: 600)) }

    private func choose(_ new: CLLocationCoordinate2D) {
        place = new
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
                choose(found[0].placemark.coordinate)
                found = []
            }
        }
    }
}

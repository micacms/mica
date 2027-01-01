import MapKit
import MicaContent
import SwiftUI

/// The entries of a list on a map. The map of UIKit, because it puts many pins that are close to each other into one.
struct EntryMap: UIViewRepresentable {
    let entries: [Entry]
    let near: Nearby?
    /// Those that a tap chose: one, or all at the same place.
    @Binding var chosen: [Entry]
    /// The part of the map that somebody moved to: its centre, and the way to its nearest edge.
    @Binding var area: Nearby?

    final class Pin: MKPointAnnotation {
        let entry: Entry
        init(_ entry: Entry, at place: Place) {
            self.entry = entry
            super.init()
            coordinate = place.coordinate
            title = entry.title
        }
    }

    func makeCoordinator() -> Guide { Guide(self) }

    func makeUIView(context: Context) -> SizedMap {
        let map = SizedMap()
        map.delegate = context.coordinator
        map.register(MKMarkerAnnotationView.self, forAnnotationViewWithReuseIdentifier: "pin")
        map.register(MKMarkerAnnotationView.self, forAnnotationViewWithReuseIdentifier: MKMapViewDefaultClusterAnnotationViewReuseIdentifier)
        map.pointOfInterestFilter = .excludingAll
        map.isPitchEnabled = false
        let taps = UITapGestureRecognizer()
        taps.numberOfTapsRequired = 2
        for touch in [UIPanGestureRecognizer(), UIPinchGestureRecognizer(), taps] {
            touch.addTarget(context.coordinator, action: #selector(Guide.touch))
            touch.delegate = context.coordinator
            map.addGestureRecognizer(touch)
        }
        map.layoutMargins = .init(top: 16, left: 16, bottom: 16, right: 16)
        return map
    }

    func updateUIView(_ map: SizedMap, context: Context) {
        let guide = context.coordinator
        let isNew = guide.near != near || !guide.hasShown
        guide.map = self
        // The map asks nobody for permission.
        map.showsUserLocation = Whereabouts.shared.isAllowed
        if guide.entries != entries {
            guide.entries = entries
            map.removeAnnotations(map.annotations.filter { $0 is Pin })
            map.addAnnotations(entries.compactMap { entry in entry.place.map { Pin(entry, at: $0) } })
        }
        guard isNew else { return }
        guide.near = near
        map.removeOverlays(map.overlays)
        if let near, let metres = near.metres {
            let circle = MKCircle(center: near.center.coordinate, radius: metres)
            map.addOverlay(circle)
            show(circle.boundingMapRect, on: map, guide)
        } else {
            let around = near.map { [MKMapPoint($0.center.coordinate)] } ?? []
            // With a centre, its nearest entries; the others can be far away.
            let points = around + (near == nil ? entries : Array(entries.prefix(5))).compactMap { $0.place.map { MKMapPoint($0.coordinate) } }
            guard !points.isEmpty else { return }
            let area = points.reduce(MKMapRect.null) { $0.union(MKMapRect(origin: $1, size: .init(width: 1, height: 1))) }
            let least = 1000 * MKMapPointsPerMeterAtLatitude(points[0].coordinate.latitude)
            show(area.insetBy(dx: min(0, (area.width - least) / 2), dy: min(0, (area.height - least) / 2)), on: map, guide)
        }
    }

    private func show(_ area: MKMapRect, on map: SizedMap, _ guide: Guide) {
        map.whenSized = { [animated = guide.hasShown] map in
            map.setVisibleMapRect(area, edgePadding: .init(top: 64, left: 40, bottom: 40, right: 40), animated: animated)
        }
        guide.hasShown = true
        guide.isMoved = false
    }

    /// A map without a size cannot show an area.
    final class SizedMap: MKMapView {
        var whenSized: ((MKMapView) -> Void)? { didSet { run() } }
        override func layoutSubviews() {
            super.layoutSubviews()
            run()
        }
        private func run() {
            guard !bounds.isEmpty, let work = whenSized else { return }
            whenSized = nil
            work(self)
        }
    }

    final class Guide: NSObject, MKMapViewDelegate, UIGestureRecognizerDelegate {
        var map: EntryMap
        var entries: [Entry] = [], near: Nearby?, hasShown = false
        /// A finger moved the map since the app did.
        var isMoved = false
        init(_ map: EntryMap) { self.map = map }

        @objc func touch() { isMoved = true }
        /// The map itself moves with the same touch.
        func gestureRecognizer(_ me: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }

        func mapView(_ view: MKMapView, viewFor annotation: any MKAnnotation) -> MKAnnotationView? {
            guard !(annotation is MKUserLocation) else { return nil }
            let cluster = annotation as? MKClusterAnnotation
            let pin =
                view.dequeueReusableAnnotationView(
                    withIdentifier: cluster == nil ? "pin" : MKMapViewDefaultClusterAnnotationViewReuseIdentifier, for: annotation) as! MKMarkerAnnotationView
            pin.markerTintColor = .malachite
            pin.glyphTintColor = .onMalachite
            pin.glyphImage = cluster == nil ? UIImage(systemName: "mappin") : nil
            pin.glyphText = cluster.map { "\($0.memberAnnotations.count)" }
            pin.clusteringIdentifier = cluster == nil ? "entries" : nil
            pin.displayPriority = cluster == nil ? .defaultHigh : .required
            pin.canShowCallout = false
            return pin
        }

        func mapView(_ view: MKMapView, didSelect annotation: any MKAnnotation) {
            if let pin = annotation as? Pin { map.chosen = [pin.entry] }
            guard let cluster = annotation as? MKClusterAnnotation else { return }
            let pins = cluster.memberAnnotations.compactMap { $0 as? Pin }
            let first = Place(cluster.coordinate)
            // No zoom takes those at the same place apart.
            if pins.allSatisfy({ Place($0.coordinate).distance(to: first) < 20 }) {
                map.chosen = pins.map(\.entry)
            } else {
                view.deselectAnnotation(cluster, animated: false)
                isMoved = false
                view.showAnnotations(pins, animated: true)
            }
        }

        func mapView(_ view: MKMapView, didDeselect annotation: any MKAnnotation) { if view.selectedAnnotations.isEmpty { map.chosen = [] } }

        func mapView(_ view: MKMapView, regionDidChangeAnimated animated: Bool) {
            guard isMoved else { return }
            let center = Place(view.centerCoordinate)
            let region = view.region
            let up = center.distance(to: Place(latitude: center.latitude + region.span.latitudeDelta / 2, longitude: center.longitude))
            let across = center.distance(to: Place(latitude: center.latitude, longitude: center.longitude + region.span.longitudeDelta / 2))
            map.area = Nearby(center: center, metres: min(up, across), isHere: false)
        }

        func mapView(_ view: MKMapView, rendererFor overlay: any MKOverlay) -> MKOverlayRenderer {
            let circle = MKCircleRenderer(overlay: overlay)
            circle.fillColor = .malachite.withAlphaComponent(0.08)
            circle.strokeColor = .malachite
            circle.lineWidth = 1.5
            return circle
        }
    }
}

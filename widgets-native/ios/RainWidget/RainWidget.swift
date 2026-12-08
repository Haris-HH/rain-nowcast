import WidgetKit
import SwiftUI

// ตั้งค่า: เปลี่ยนเป็นโดเมนที่ deploy serve.js ไว้ (ต้องเป็น https)
enum Config {
    static let baseURL = "https://YOUR-DOMAIN.example"
    static let appGroup = "group.th.rainnow"       // แอปหลักเขียน lat/lon ลง App Group นี้ เพื่อให้ widget ตามตำแหน่งผู้ใช้
    static let defaultLat = 13.756, defaultLon = 100.502
}

struct Payload: Decodable {
    let headline: String, sub: String, cond: String, pmLevel: String, alert: String
    let temp: Int, pmSev: Int, alertSev: Int
    let pm25: Int?
    let eventAt: Double?                           // ms since epoch
}

struct Entry: TimelineEntry {
    let date: Date
    let data: Payload?
}

struct Provider: TimelineProvider {
    func placeholder(in context: Context) -> Entry { Entry(date: .now, data: nil) }
    func getSnapshot(in context: Context, completion: @escaping (Entry) -> Void) { completion(Entry(date: .now, data: nil)) }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Entry>) -> Void) {
        let d = UserDefaults(suiteName: Config.appGroup)
        let lat = d?.object(forKey: "lat") as? Double ?? Config.defaultLat
        let lon = d?.object(forKey: "lon") as? Double ?? Config.defaultLon
        guard let url = URL(string: "\(Config.baseURL)/api/widget?lat=\(lat)&lon=\(lon)") else { return }
        URLSession.shared.dataTask(with: url) { data, _, _ in
            let p = data.flatMap { try? JSONDecoder().decode(Payload.self, from: $0) }
            // ขอรีเฟรชใหม่ทุก 15 นาที (ระบบเป็นผู้กำหนดเวลาจริง) — ตัวนับถอยหลังเดินเองด้วย Text(.timer)
            completion(Timeline(entries: [Entry(date: .now, data: p)], policy: .after(.now.addingTimeInterval(15 * 60))))
        }.resume()
    }
}

private func sevColor(_ s: Int) -> Color {
    [Color(red: 0.24, green: 0.86, blue: 0.59), Color(red: 1, green: 0.78, blue: 0.34),
     Color(red: 1, green: 0.54, blue: 0.24), Color(red: 1, green: 0.30, blue: 0.43)][min(max(s, 0), 3)]
}

struct RainWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: Entry

    var body: some View {
        if let d = entry.data {
            switch family {
            case .accessoryRectangular:
                VStack(alignment: .leading) {
                    Text(d.headline).font(.headline)
                    if let t = d.eventAt { Text(Date(timeIntervalSince1970: t / 1000), style: .timer).font(.title3).monospacedDigit() }
                    else { Text(d.sub).font(.caption) }
                }
            default:
                VStack(alignment: .leading, spacing: 4) {
                    Text(d.headline).font(.headline).foregroundColor(.white).lineLimit(1)
                    if let t = d.eventAt {
                        Text(Date(timeIntervalSince1970: t / 1000), style: .timer)
                            .font(.system(size: 36, weight: .light)).monospacedDigit()
                            .foregroundColor(Color(red: 0.37, green: 0.88, blue: 1))
                    }
                    Text(d.sub).font(.caption).foregroundColor(.white.opacity(0.65))
                    Spacer(minLength: 0)
                    if !d.alert.isEmpty { Text(d.alert).font(.caption2).foregroundColor(sevColor(d.alertSev)).lineLimit(2) }
                    HStack {
                        Text("\(d.temp)° \(d.cond)").font(.footnote).foregroundColor(.white)
                        Spacer()
                        Text("PM2.5 \(d.pm25.map(String.init) ?? "-")").font(.footnote).foregroundColor(sevColor(d.pmSev))
                    }
                }
            }
        } else {
            Text("แตะเพื่อเปิดแอป").font(.footnote).foregroundColor(.white.opacity(0.7))
        }
    }
}

@main
struct RainWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "RainWidget", provider: Provider()) { entry in
            if #available(iOS 17.0, *) {
                RainWidgetView(entry: entry).containerBackground(Color(red: 0.04, green: 0.11, blue: 0.25), for: .widget)
            } else {
                RainWidgetView(entry: entry).padding().background(Color(red: 0.04, green: 0.11, blue: 0.25))
            }
        }
        .configurationDisplayName("ฝนจะตกอีกกี่นาที")
        .description("นับถอยหลังฝนตก PM2.5 และเตือนภัย")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

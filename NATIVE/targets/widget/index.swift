import WidgetKit
import SwiftUI

// MARK: - Shared data

// Must match the App Group id in expo-target.config.js and the main app entitlement.
private let appGroupId = "group.com.geoffreynyaga.adam"
// Must match the key the RN bridge writes (VoiceCaptureBridge.writeWidgetData).
private let storageKey = "todayTasks"

// One task row, mirrors the JSON the RN app writes.
struct WidgetTask: Codable, Identifiable {
  let id: String
  let title: String
  let priority: Int
  let isBoss: Bool
  let colorHex: String
}

// Top-level payload written by the app.
struct WidgetPayload: Codable {
  let updatedAt: String
  let tasks: [WidgetTask]
}

// Reads and decodes the payload from the shared container. Returns [] on any miss.
func loadTasks() -> [WidgetTask] {
  guard
    let defaults = UserDefaults(suiteName: appGroupId),
    let json = defaults.string(forKey: storageKey),
    let data = json.data(using: .utf8),
    let payload = try? JSONDecoder().decode(WidgetPayload.self, from: data)
  else {
    return []
  }
  return payload.tasks
}

// MARK: - Timeline

struct TasksEntry: TimelineEntry {
  let date: Date
  let tasks: [WidgetTask]
}

struct TasksProvider: TimelineProvider {
  func placeholder(in context: Context) -> TasksEntry {
    TasksEntry(
      date: Date(),
      tasks: [
        WidgetTask(
          id: "preview",
          title: "Plan the day",
          priority: 1,
          isBoss: true,
          colorHex: "#DC2626"
        )
      ]
    )
  }

  func getSnapshot(in context: Context, completion: @escaping (TasksEntry) -> Void) {
    completion(TasksEntry(date: Date(), tasks: loadTasks()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<TasksEntry>) -> Void) {
    let entry = TasksEntry(date: Date(), tasks: loadTasks())
    // Ask WidgetKit to refresh in ~30 min as a backstop. The app also forces a
    // reload via WidgetCenter whenever it writes fresh data.
    let next = Calendar.current.date(byAdding: .minute, value: 30, to: Date())!
    completion(Timeline(entries: [entry], policy: .after(next)))
  }
}

// MARK: - Color helper

extension Color {
  // Parses "#RRGGBB". Falls back to gray on bad input.
  init(hex: String) {
    let cleaned = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
    var value: UInt64 = 0
    guard cleaned.count == 6, Scanner(string: cleaned).scanHexInt64(&value) else {
      self = .gray
      return
    }
    let r = Double((value >> 16) & 0xFF) / 255
    let g = Double((value >> 8) & 0xFF) / 255
    let b = Double(value & 0xFF) / 255
    self = Color(red: r, green: g, blue: b)
  }
}

extension View {
  @ViewBuilder
  func adamWidgetBackground() -> some View {
    if #available(iOSApplicationExtension 17.0, *) {
      containerBackground(.fill.tertiary, for: .widget)
    } else {
      background(Color(white: 0.96))
    }
  }
}

// MARK: - Home screen views

// One row: priority color dot, title, optional boss star.
struct TaskRow: View {
  let task: WidgetTask

  var body: some View {
    HStack(spacing: 8) {
      Circle()
        .fill(Color(hex: task.colorHex))
        .frame(width: 8, height: 8)
      Text(task.title)
        .font(.system(size: 14))
        .lineLimit(1)
      Spacer(minLength: 0)
      if task.isBoss {
        Image(systemName: "star.fill")
          .font(.system(size: 10))
          .foregroundStyle(.yellow)
      }
    }
  }
}

struct HomeView: View {
  let tasks: [WidgetTask]
  let maxRows: Int

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text("Due today")
        .font(.system(size: 12, weight: .semibold))
        .foregroundStyle(.secondary)

      if tasks.isEmpty {
        Spacer()
        Text("Nothing due today")
          .font(.system(size: 14))
          .foregroundStyle(.secondary)
        Spacer()
      } else {
        ForEach(tasks.prefix(maxRows)) { task in
          TaskRow(task: task)
        }
        Spacer(minLength: 0)
      }
    }
  }
}

struct SmallHomeView: View {
  let tasks: [WidgetTask]

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      Text("Due today")
        .font(.system(size: 12, weight: .semibold))
        .foregroundStyle(.secondary)

      if let topTask = tasks.first {
        VStack(alignment: .leading, spacing: 10) {
          HStack(alignment: .top) {
            Circle()
              .fill(Color(hex: topTask.colorHex))
              .frame(width: 10, height: 10)

            Spacer(minLength: 0)

            Text("P\(topTask.priority)")
              .font(.system(size: 11, weight: .semibold))
              .foregroundStyle(Color(hex: topTask.colorHex))
              .padding(.horizontal, 8)
              .padding(.vertical, 4)
              .background(Color(hex: topTask.colorHex).opacity(0.14))
              .clipShape(Capsule())
          }

          Text(topTask.title)
            .font(.system(size: 16, weight: .semibold))
            .lineLimit(4)
            .fixedSize(horizontal: false, vertical: true)

          Spacer(minLength: 0)

          VStack(alignment: .leading, spacing: 4) {
            Text("\(tasks.count)")
              .font(.system(size: 24, weight: .bold))
            Text(tasks.count == 1 ? "task due" : "tasks due")
              .font(.system(size: 12))
              .foregroundStyle(.secondary)
          }

          if topTask.isBoss {
            Label("Boss task", systemImage: "star.fill")
              .font(.system(size: 11, weight: .medium))
              .foregroundStyle(.yellow)
          }
        }
      } else {
        Spacer()
        Text("Nothing due today")
          .font(.system(size: 14))
          .foregroundStyle(.secondary)
        Spacer()
      }
    }
  }
}

// MARK: - Lock screen (accessory) views

struct AccessoryView: View {
  let family: WidgetFamily
  let tasks: [WidgetTask]

  var body: some View {
    switch family {
    case .accessoryCircular:
      VStack(spacing: 0) {
        Text("\(tasks.count)")
          .font(.system(size: 20, weight: .bold))
        Text("due")
          .font(.system(size: 9))
      }
    case .accessoryInline:
      Text(tasks.isEmpty ? "Nothing due today" : "\(tasks.count) due: \(tasks[0].title)")
    default:
      VStack(alignment: .leading, spacing: 2) {
        Text("\(tasks.count) due today")
          .font(.system(size: 13, weight: .semibold))
        if let next = tasks.first {
          Text(next.title)
            .font(.system(size: 12))
            .lineLimit(1)
        }
      }
    }
  }
}

// MARK: - Widget entry point

struct AdamTasksWidgetEntryView: View {
  @Environment(\.widgetFamily) var family
  var entry: TasksEntry
  private let tasksURL = URL(string: "native:///tasks")

  var body: some View {
    Group {
      switch family {
      case .systemSmall:
        SmallHomeView(tasks: entry.tasks)
      case .systemMedium:
        HomeView(tasks: entry.tasks, maxRows: 3)
      case .systemLarge:
        HomeView(tasks: entry.tasks, maxRows: 5)
      default:
        AccessoryView(family: family, tasks: entry.tasks)
      }
    }
    .widgetURL(tasksURL)
  }
}

@main
struct AdamTasksWidget: Widget {
  let kind = "AdamTasksWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: TasksProvider()) { entry in
      AdamTasksWidgetEntryView(entry: entry)
        .adamWidgetBackground()
    }
    .configurationDisplayName("Today's Tasks")
    .description("Your tasks due today, by priority.")
    .supportedFamilies([
      .systemSmall,
      .systemMedium,
      .systemLarge,
      .accessoryCircular,
      .accessoryRectangular,
      .accessoryInline,
    ])
  }
}

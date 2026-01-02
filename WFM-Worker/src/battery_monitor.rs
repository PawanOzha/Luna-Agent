use battery::{Manager, State};
use serde::{Deserialize, Serialize};
use std::error::Error;

/// Battery information structure
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatteryInfo {
    /// Battery percentage (0-100)
    pub percentage: f32,
    /// Battery state (Charging, Discharging, Full, etc.)
    pub state: String,
    /// Time to full charge (in minutes), if charging
    pub time_to_full: Option<u64>,
    /// Time to empty (in minutes), if discharging
    pub time_to_empty: Option<u64>,
    /// Battery health percentage (0-100)
    pub health: f32,
    /// Current voltage
    pub voltage: f32,
    /// Whether AC adapter is plugged in
    pub is_charging: bool,
}

/// Battery monitor to track system battery status
pub struct BatteryMonitor {
    manager: Manager,
}

impl BatteryMonitor {
    /// Create a new battery monitor
    pub fn new() -> Result<Self, Box<dyn Error>> {
        let manager = Manager::new()?;
        Ok(BatteryMonitor { manager })
    }

    /// Get current battery information
    pub fn get_battery_info(&self) -> Result<BatteryInfo, Box<dyn Error>> {
        // Get the first battery (most systems have only one)
        let batteries = self.manager.batteries()?;

        for battery_result in batteries {
            let battery = battery_result?;

            // Calculate percentage
            let state_of_charge = battery.state_of_charge().get::<battery::units::ratio::percent>();
            let percentage = state_of_charge as f32;

            // Get battery state
            let state = match battery.state() {
                State::Charging => "Charging",
                State::Discharging => "Discharging",
                State::Empty => "Empty",
                State::Full => "Full",
                State::Unknown => "Unknown",
                _ => "Unknown",
            };

            // Calculate time to full/empty
            let time_to_full = battery.time_to_full().map(|t| t.get::<battery::units::time::minute>() as u64);
            let time_to_empty = battery.time_to_empty().map(|t| t.get::<battery::units::time::minute>() as u64);

            // Calculate battery health (state of health)
            let state_of_health = battery.state_of_health().get::<battery::units::ratio::percent>();
            let health = state_of_health as f32;

            // Get voltage
            let voltage = battery.voltage().get::<battery::units::electric_potential::volt>();

            // Check if charging
            let is_charging = matches!(battery.state(), State::Charging);

            return Ok(BatteryInfo {
                percentage,
                state: state.to_string(),
                time_to_full,
                time_to_empty,
                health,
                voltage,
                is_charging,
            });
        }

        Err("No battery found".into())
    }

    /// Get battery percentage only (quick check)
    pub fn get_percentage(&self) -> Result<f32, Box<dyn Error>> {
        let info = self.get_battery_info()?;
        Ok(info.percentage)
    }

    /// Check if battery is low (below threshold)
    pub fn is_battery_low(&self, threshold: f32) -> Result<bool, Box<dyn Error>> {
        let percentage = self.get_percentage()?;
        Ok(percentage < threshold)
    }

    /// Get battery info as JSON string
    pub fn get_battery_info_json(&self) -> Result<String, Box<dyn Error>> {
        let info = self.get_battery_info()?;
        let json = serde_json::to_string_pretty(&info)?;
        Ok(json)
    }

    /// Monitor battery and call callback when percentage changes
    pub fn monitor_with_callback<F>(&self, mut callback: F, interval_secs: u64) -> Result<(), Box<dyn Error>>
    where
        F: FnMut(&BatteryInfo),
    {
        use std::thread;
        use std::time::Duration;

        let mut last_percentage: Option<f32> = None;

        loop {
            match self.get_battery_info() {
                Ok(info) => {
                    // Only call callback if percentage changed
                    if last_percentage.is_none() || last_percentage.unwrap() != info.percentage {
                        callback(&info);
                        last_percentage = Some(info.percentage);
                    }
                }
                Err(e) => {
                    eprintln!("Error getting battery info: {}", e);
                }
            }

            thread::sleep(Duration::from_secs(interval_secs));
        }
    }
}

impl Default for BatteryMonitor {
    fn default() -> Self {
        Self::new().expect("Failed to create battery monitor")
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_battery_monitor_creation() {
        let monitor = BatteryMonitor::new();
        assert!(monitor.is_ok());
    }

    #[test]
    fn test_get_battery_info() {
        if let Ok(monitor) = BatteryMonitor::new() {
            let info = monitor.get_battery_info();
            if let Ok(battery_info) = info {
                assert!(battery_info.percentage >= 0.0 && battery_info.percentage <= 100.0);
                println!("Battery: {}%", battery_info.percentage);
            }
        }
    }

    #[test]
    fn test_get_percentage() {
        if let Ok(monitor) = BatteryMonitor::new() {
            let percentage = monitor.get_percentage();
            if let Ok(pct) = percentage {
                assert!(pct >= 0.0 && pct <= 100.0);
            }
        }
    }
}

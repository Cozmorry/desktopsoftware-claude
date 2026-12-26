// Copyright 2026 Tahsan Ahmed Rafat and contributors
// SPDX-License-Identifier: Apache-2.0

//! The one Smooth build this app installs, and its verified download.
//!
//! Smooth's files are not signed, so the version and its SHA-256 are pinned
//! here: a replaced or tampered release can never be installed. To move to a
//! newer version, review it and change the constants together. Installed
//! copies update themselves, after asking.

use std::io::Read;
use std::path::Path;

use sha2::{Digest, Sha256};

use crate::WidgetError;

/// Version that is installed.
pub const VERSION: &str = "0.5.0";
/// Size of the file in bytes.
pub const SIZE: u64 = 3_563_520;
const SHA256: &str = "021c7aa1c31902a1327bb6ffe1932b7f3e88d5820c7375cbc1104b5bf909d2e5";
const URL: &str = "https://github.com/fursonek/smooth/releases/download/v0.5.0/smooth.exe";

fn is_genuine(bytes: &[u8]) -> bool {
    hex::encode(Sha256::digest(bytes)) == SHA256
}

/// A quick look for showing the state. Before it is run, [`is_ready`] decides.
pub fn seems_ready(path: &Path) -> bool {
    path.metadata().is_ok_and(|meta| meta.len() == SIZE)
}

/// Whether `path` holds the pinned build, unchanged.
pub fn is_ready(path: &Path) -> bool {
    // The length first: it saves reading a file that can't be it.
    seems_ready(path) && std::fs::read(path).is_ok_and(|bytes| is_genuine(&bytes))
}

/// Downloads the pinned build to `path` unless it is there already.
/// `progress` gets the share that has arrived, 0 to 1.
pub fn fetch(path: &Path, progress: &mut dyn FnMut(f32)) -> Result<(), WidgetError> {
    if is_ready(path) {
        return Ok(());
    }
    let failed = |error: reqwest::Error| WidgetError::Download(error.without_url().to_string());
    let response = reqwest::blocking::Client::builder()
        .https_only(true)
        .connect_timeout(std::time::Duration::from_secs(20))
        .timeout(std::time::Duration::from_secs(300))
        .user_agent("windows-all-in-one-utility")
        .build()
        .and_then(|client| client.get(URL).send())
        .and_then(reqwest::blocking::Response::error_for_status)
        .map_err(failed)?;

    // One byte more than expected is enough to know it is the wrong file.
    let mut reader = response.take(SIZE + 1);
    let mut bytes = Vec::with_capacity(SIZE as usize + 1);
    let mut chunk = [0u8; 64 * 1024];
    loop {
        let read = reader
            .read(&mut chunk)
            .map_err(|error| WidgetError::Download(error.to_string()))?;
        if read == 0 {
            break;
        }
        bytes.extend_from_slice(&chunk[..read]);
        progress(bytes.len() as f32 / SIZE as f32);
    }
    if !is_genuine(&bytes) {
        return Err(WidgetError::Checksum);
    }
    store(path, &bytes).map_err(|error| WidgetError::Download(error.to_string()))
}

/// Writes next to `path` and swaps it in, so it is never half written.
pub(crate) fn store(path: &Path, bytes: &[u8]) -> std::io::Result<()> {
    if let Some(folder) = path.parent() {
        std::fs::create_dir_all(folder)?;
    }
    let partial = path.with_extension("part");
    std::fs::write(&partial, bytes)?;
    std::fs::rename(&partial, path)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_pinned_file_counts_as_ready() {
        let folder = std::env::temp_dir().join(format!("aio-widgets-{}", std::process::id()));
        let path = folder.join("smooth.exe");
        assert!(!is_ready(&path), "a missing file");
        store(&path, b"short").unwrap();
        assert!(!is_ready(&path), "the wrong length");
        store(&path, &vec![0; SIZE as usize]).unwrap();
        assert!(!is_ready(&path), "the right length, other contents");
        assert!(!path.with_extension("part").exists());
        std::fs::remove_dir_all(folder).unwrap();
    }

    #[test]
    fn the_address_names_the_pinned_version() {
        assert!(URL.contains(&format!("/fursonek/smooth/releases/download/v{VERSION}/")));
        assert_eq!(SHA256.len(), 64);
    }
}

use crate::{model::Control, policy};
use anyhow::{ensure, Context, Result};
use reqwest::{header, Client, RequestBuilder, Response};
use semver::Version;
use serde::Deserialize;
use std::{future::Future, time::Duration};
use url::Url;

const EXPIRED_RELEASE_LINK: u16 = 618;

#[derive(Clone, Debug, Deserialize)]
pub struct Release {
    pub tag_name: String,
    pub draft: bool,
    pub prerelease: bool,
    #[serde(default)]
    pub published_at: Option<String>,
    #[serde(default)]
    pub assets: Vec<Asset>,
}
#[derive(Clone, Debug, Deserialize)]
pub struct Asset {
    pub name: String,
    pub size: u64,
    pub browser_download_url: String,
    pub state: String,
}
impl Release {
    pub fn version(&self) -> Result<Version> {
        ensure!(
            !self.draft && !self.prerelease,
            crate::localization::message("errorStableReleaseRequired")
        );
        ensure!(
            self.published_at.as_deref().is_some_and(|v| !v.is_empty()),
            crate::localization::message("errorReleaseUnpublished")
        );
        policy::stable(
            self.tag_name
                .strip_prefix('v')
                .context(crate::localization::message("errorInvalidReleaseTag"))?,
        )
    }
    pub fn asset(&self, name: &str, expected_size: Option<u64>) -> Result<&Asset> {
        let version = self.version()?;
        let matches: Vec<_> = self.assets.iter().filter(|a| a.name == name).collect();
        ensure!(
            matches.len() == 1,
            crate::localization::format_selected("errorIncompleteRelease", &[("name", name)])
        );
        let asset = matches[0];
        ensure!(
            asset.state == "uploaded"
                && asset.size > 0
                && expected_size.is_none_or(|size| size == asset.size)
                && asset.browser_download_url == policy::asset_url(&version, name)?.as_str(),
            crate::localization::message("errorAssetMetadataMismatch")
        );
        Ok(asset)
    }
}

pub struct Network {
    http: Client,
    runtime: tokio::runtime::Runtime,
    api_authorization: Option<header::HeaderValue>,
}
impl Network {
    fn request(&self, url: Url, timeout: Duration) -> RequestBuilder {
        // Never put API credentials in client-wide default headers: release
        // assets redirect to separate download hosts and must remain anonymous.
        let authorized = policy::allowed_api(&url);
        let mut request = self
            .http
            .get(url)
            .header(header::ACCEPT, "application/vnd.github+json")
            .timeout(timeout);
        if let Some(value) = self.api_authorization.as_ref().filter(|_| authorized) {
            request = request.header(header::AUTHORIZATION, value.clone());
        }
        request
    }

    fn wait<T>(
        &self,
        future: impl Future<Output = reqwest::Result<T>>,
        control: &Control,
    ) -> Result<T> {
        self.runtime.block_on(async { tokio::pin!(future); loop { control.check()?;
            tokio::select! { value = &mut future => return Ok(value?), _ = tokio::time::sleep(Duration::from_millis(100)) => {} }
        } })
    }
    fn get(&self, url: Url, timeout: Duration, control: &Control) -> Result<Response> {
        // reqwest creates its timeout when send() is called, so construct the
        // request future inside the owned runtime, not before block_on().
        self.wait(async { self.request(url, timeout).send().await }, control)
    }
    pub fn chunk(&self, response: &mut Response, control: &Control) -> Result<Option<Vec<u8>>> {
        Ok(self
            .wait(response.chunk(), control)?
            .map(|bytes| bytes.to_vec()))
    }
}

pub fn client() -> Result<Network> {
    client_with_token(std::env::var("OGC_RECOVERY_GITHUB_TOKEN").ok().as_deref())
}
fn client_with_token(token: Option<&str>) -> Result<Network> {
    let api_authorization = token
        .map(str::trim)
        .filter(|token| !token.is_empty())
        .map(|token| {
            let mut value = header::HeaderValue::from_str(&format!("Bearer {token}"))
                .context(crate::localization::message("errorApiAuthorization"))?;
            value.set_sensitive(true);
            Ok::<_, anyhow::Error>(value)
        })
        .transpose()?;
    let http = Client::builder()
        .user_agent(concat!(
            "Open-Git-Control-Recovery/",
            env!("CARGO_PKG_VERSION")
        ))
        .redirect(reqwest::redirect::Policy::none())
        .https_only(true)
        .connect_timeout(Duration::from_secs(10))
        .read_timeout(Duration::from_secs(30))
        .build()?;
    let runtime = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()?;
    Ok(Network {
        http,
        runtime,
        api_authorization,
    })
}
pub fn api<T: serde::de::DeserializeOwned>(
    client: &Network,
    url: Url,
    control: &Control,
) -> Result<T> {
    control.check()?;
    ensure!(
        policy::allowed_api(&url),
        crate::localization::message("errorApiAddress")
    );
    let response = client.get(url, Duration::from_secs(45), control)?;
    let text = bounded(client, response, 8 * 1024 * 1024, control)?;
    serde_json::from_slice(&text).context(crate::localization::message("errorReleaseResponse"))
}
pub fn releases(client: &Network, page: u32, control: &Control) -> Result<(Vec<Release>, bool)> {
    let all: Vec<Release> = api(
        client,
        policy::api_url(&format!("releases?per_page=50&page={page}")),
        control,
    )?;
    let more = all.len() == 50 && page < 1000;
    Ok((
        all.into_iter().filter(|r| r.version().is_ok()).collect(),
        more,
    ))
}
pub fn release(client: &Network, version: &Version, control: &Control) -> Result<Release> {
    let release: Release = api(
        client,
        policy::api_url(&format!("releases/tags/v{version}")),
        control,
    )?;
    ensure!(
        release.version()? == *version,
        crate::localization::message("errorReleaseVersionChanged")
    );
    Ok(release)
}
pub fn latest(client: &Network, control: &Control) -> Result<Release> {
    let release: Release = api(client, policy::api_url("releases/latest"), control)?;
    release.version()?;
    Ok(release)
}
pub fn asset_response(client: &Network, initial: Url, control: &Control) -> Result<Response> {
    asset_response_with(initial, control, |url| {
        client.get(url, Duration::from_secs(15 * 60), control)
    })
}

fn asset_response_with(
    initial: Url,
    control: &Control,
    mut get: impl FnMut(Url) -> Result<Response>,
) -> Result<Response> {
    control.check()?;
    ensure!(
        policy::allowed_redirect(&initial, &initial),
        crate::localization::message("errorAssetAddress")
    );

    let response = follow_asset_redirects(initial.clone(), &initial, control, &mut get)?;
    let response = if response.status().as_u16() == EXPIRED_RELEASE_LINK {
        drop(response);
        // A cached GitHub redirect can outlive its signed CDN URL. Request a
        // new redirect from the approved asset address rather than reuse it.
        let mut refresh = initial.clone();
        refresh
            .query_pairs_mut()
            .append_pair("ogc-retry", &uuid::Uuid::new_v4().simple().to_string());
        follow_asset_redirects(refresh, &initial, control, &mut get)?
    } else {
        response
    };

    let asset = initial.path().rsplit('/').next().unwrap_or_default();
    ensure!(
        response.status().is_success(),
        crate::localization::format_selected(
            "errorAssetDownload",
            &[
                ("asset", asset),
                ("response", &response.status().as_u16().to_string())
            ]
        )
    );
    Ok(response)
}

fn follow_asset_redirects(
    mut url: Url,
    initial: &Url,
    control: &Control,
    get: &mut impl FnMut(Url) -> Result<Response>,
) -> Result<Response> {
    for _ in 0..=5 {
        control.check()?;
        let response = get(url.clone())?;
        if !response.status().is_redirection() {
            return Ok(response);
        }
        let location = response
            .headers()
            .get(header::LOCATION)
            .context(crate::localization::message("errorDownloadRedirectMissing"))?
            .to_str()?;
        url = url.join(location)?;
        ensure!(
            policy::allowed_redirect(&url, initial),
            crate::localization::message("errorDownloadSource")
        );
    }
    anyhow::bail!(crate::localization::message("errorDownloadRedirectLimit"))
}
fn bounded(
    client: &Network,
    mut response: Response,
    limit: u64,
    control: &Control,
) -> Result<Vec<u8>> {
    ensure!(
        response.status().is_success(),
        crate::localization::format_selected(
            "errorReleaseRequest",
            &[("response", &response.status().as_u16().to_string())]
        )
    );
    ensure!(
        response.content_length().is_none_or(|n| n <= limit),
        crate::localization::message("errorReleaseResponseSize")
    );
    let mut bytes = Vec::new();
    while let Some(chunk) = client.chunk(&mut response, control)? {
        ensure!(
            (bytes.len() + chunk.len()) as u64 <= limit,
            crate::localization::message("errorReleaseResponseSize")
        );
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}
pub fn manifest(
    client: &Network,
    release: &Release,
    platform: &str,
    control: &Control,
) -> Result<policy::Manifest> {
    let version = release.version()?;
    let source = policy::source();
    let feed = &source
        .platforms
        .get(platform)
        .context(crate::localization::message("errorUnsupportedPlatform"))?
        .feed;
    release.asset(feed, None)?;
    let response = asset_response(client, policy::asset_url(&version, feed)?, control)?;
    let bytes = bounded(client, response, 1024 * 1024, control)?;
    let text = std::str::from_utf8(&bytes)
        .context(crate::localization::message("errorReleaseMetadataEncoding"))?;
    let manifest = policy::manifest(text, platform, &version)?;
    for file in &manifest.files {
        release.asset(&file.url, Some(file.size))?;
    }
    Ok(manifest)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn linux_feed() -> Url {
        policy::asset_url(&Version::new(3, 0, 5), "latest-linux.yml").unwrap()
    }

    fn cdn_link(signature: &str) -> Url {
        Url::parse(&format!(
            "https://release-assets.githubusercontent.com/github-production-release-asset/{}/11111111-2222-4333-8444-555555555555?signature={signature}",
            policy::source().repository_id
        ))
        .unwrap()
    }

    fn reply(status: u16, location: Option<&Url>) -> Response {
        let mut builder = http::Response::builder().status(status);
        if let Some(location) = location {
            builder = builder.header(header::LOCATION, location.as_str());
        }
        builder.body("").unwrap().into()
    }

    #[test]
    fn refreshes_an_expired_cdn_link_via_the_official_asset() {
        let initial = linux_feed();
        let stale = cdn_link("expired");
        let fresh = cdn_link("fresh");
        let mut responses = [
            reply(302, Some(&stale)),
            reply(618, None),
            reply(302, Some(&fresh)),
            reply(200, None),
        ]
        .into_iter();
        let mut requested = Vec::new();
        let response = asset_response_with(initial.clone(), &Control::default(), |url| {
            requested.push(url);
            Ok(responses.next().unwrap())
        })
        .unwrap();

        assert_eq!(response.status(), reqwest::StatusCode::OK);
        assert_eq!(requested.len(), 4);
        assert_eq!(requested[0], initial);
        assert_eq!(requested[1], stale);
        let mut retry = requested[2].clone();
        let (key, nonce) = retry.query_pairs().next().unwrap();
        assert_eq!(key, "ogc-retry");
        assert!(uuid::Uuid::parse_str(&nonce).is_ok());
        assert_eq!(retry.query_pairs().count(), 1);
        retry.set_query(None);
        assert_eq!(retry, initial);
        assert_eq!(requested[3], fresh);
    }

    #[test]
    fn retries_at_most_once_and_reports_the_asset_name() {
        for (status, attempts) in [(618, 2), (404, 1)] {
            let mut requests = 0;
            let error = asset_response_with(linux_feed(), &Control::default(), |_| {
                requests += 1;
                Ok(reply(status, None))
            })
            .unwrap_err();

            assert_eq!(requests, attempts);
            assert_eq!(
                error.to_string(),
                format!("Release asset latest-linux.yml download failed (HTTP {status}). Try again later.")
            );
        }
    }

    #[test]
    fn revalidates_redirects_when_refreshing_an_expired_link() {
        let stale = cdn_link("expired");
        let unapproved = Url::parse("https://example.invalid/latest-linux.yml").unwrap();
        let mut responses = [
            reply(302, Some(&stale)),
            reply(618, None),
            reply(302, Some(&unapproved)),
        ]
        .into_iter();
        let error = asset_response_with(linux_feed(), &Control::default(), |url| {
            assert_ne!(url, unapproved);
            Ok(responses.next().unwrap())
        })
        .unwrap_err();
        assert_eq!(
            error.to_string(),
            "The download left the official release source."
        );
        assert!(responses.next().is_none());
    }

    #[test]
    fn creates_request_timeouts_inside_the_owned_reactor() {
        let client = client().unwrap();
        // A refused loopback port exercises request construction without an
        // external network dependency. Previously this panicked before connect.
        assert!(client
            .get(
                Url::parse("https://127.0.0.1:0").unwrap(),
                Duration::from_secs(1),
                &Control::default()
            )
            .is_err());
    }

    #[test]
    fn scopes_optional_credentials_to_the_official_release_api() {
        let network = client_with_token(Some("test-token")).unwrap();
        let request = |url| {
            network
                .request(url, Duration::from_secs(1))
                .build()
                .unwrap()
        };
        let api = request(policy::api_url("releases/tags/v3.0.5"));
        let value = api.headers().get(header::AUTHORIZATION).unwrap();
        assert_eq!(value, "Bearer test-token");
        assert!(value.is_sensitive());
        let mut refresh = linux_feed();
        refresh
            .query_pairs_mut()
            .append_pair("ogc-retry", "test-nonce");
        for url in [
            policy::asset_url(&Version::new(3, 0, 5), "latest.yml").unwrap(),
            refresh,
            Url::parse("https://release-assets.githubusercontent.com/download").unwrap(),
            Url::parse("https://api.github.com/repos/other/project/releases").unwrap(),
            Url::parse("https://example.com/releases").unwrap(),
        ] {
            assert!(!request(url).headers().contains_key(header::AUTHORIZATION));
        }
        let anonymous = client_with_token(None).unwrap();
        assert!(!anonymous
            .request(policy::api_url("releases/latest"), Duration::from_secs(1))
            .build()
            .unwrap()
            .headers()
            .contains_key(header::AUTHORIZATION));
        assert!(client_with_token(Some("invalid\nheader")).is_err());
    }
}

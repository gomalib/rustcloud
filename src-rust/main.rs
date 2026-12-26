use axum::{
    body::Body,
    extract::{Path, Query, State},
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
    Json, Router,
};
use regex::Regex;
use reqwest::Client;
use serde::Deserialize;
use serde_json::{json, Value};
use std::sync::Arc;
use tokio::sync::RwLock;
use tower_http::{cors::CorsLayer, services::ServeDir};

#[derive(Clone)]
struct AppState {
    http: Client,
    client_id: Arc<RwLock<String>>,
}

#[derive(Deserialize)]
struct SearchQuery {
    q: String,
}

#[derive(Deserialize)]
struct AuthQuery {
    token: String,
}

#[tokio::main]
async fn main() {
    let http = Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")
        .build()
        .expect("Failed to build HTTP client");

    let state = AppState {
        http,
        client_id: Arc::new(RwLock::new(String::new())),
    };

    if let Ok(id) = fetch_client_id(&state.http).await {
        println!("[SC] client_id получен: {}", id);
        *state.client_id.write().await = id;
    } else {
        println!("[SC] Не удалось получить client_id на старте, попробую при первом запросе");
    }

    let app = Router::new()
        .route("/api/search", get(api_search))
        .route("/api/artist/:id", get(api_artist))
        .route("/api/artist/:id/:tab", get(api_artist_tab))
        .route("/api/stream/:id", get(api_stream))
        .route("/api/download/:id", get(api_download))
        .route("/api/me", get(api_me))
        .fallback_service(ServeDir::new("src"))
        .layer(CorsLayer::permissive())
        .with_state(state);

    let listener = tokio::net::TcpListener::bind("127.0.0.1:8080")
        .await
        .expect("Не удалось занять порт 8080");

    println!("Aurora запущена: http://127.0.0.1:8080");
    axum::serve(listener, app).await.unwrap();
}

async fn get_client_id(state: &AppState) -> Result<String, String> {
    {
        let id = state.client_id.read().await;
        if !id.is_empty() {
            return Ok(id.clone());
        }
    }
    let id = fetch_client_id(&state.http).await?;
    *state.client_id.write().await = id.clone();
    Ok(id)
}

async fn fetch_client_id(http: &Client) -> Result<String, String> {
    let html = http
        .get("https://soundcloud.com")
        .send()
        .await
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;

    let script_re = Regex::new(r#"https://a-v2\.sndcdn\.com/assets/[^\s"]+\.js"#).unwrap();
    let cid_re = Regex::new(r#"client_id[=:]"?([a-zA-Z0-9]{32})"?"#).unwrap();

    let scripts: Vec<&str> = script_re.find_iter(&html).map(|m| m.as_str()).collect();
    for url in scripts.into_iter().rev() {
        if let Ok(resp) = http.get(url).send().await {
            if let Ok(js) = resp.text().await {
                if let Some(cap) = cid_re.captures(&js) {
                    return Ok(cap[1].to_string());
                }
            }
        }
    }
    Err("client_id не найден".into())
}

fn fix_artwork(val: &Value, fallback: &str) -> String {
    val.as_str()
        .map(|s| s.replace("-large", "-t500x500"))
        .unwrap_or_else(|| fallback.to_string())
}

fn map_track(t: &Value) -> Value {
    let user = &t["user"];
    let avatar = fix_artwork(&user["avatar_url"], "https://picsum.photos/seed/sc/300");
    let cover = fix_artwork(&t["artwork_url"], &avatar);

    json!({
        "id": t["id"].to_string(),
        "title": t["title"].as_str().unwrap_or("Без названия"),
        "artist": user["username"].as_str().unwrap_or("Unknown"),
        "artistId": user["id"].to_string(),
        "cover": cover,
        "duration": t["duration"].as_u64().unwrap_or(0) / 1000
    })
}

async fn api_search(
    State(state): State<AppState>,
    Query(params): Query<SearchQuery>,
) -> impl IntoResponse {
    let cid = match get_client_id(&state).await {
        Ok(id) => id,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e }))),
    };

    let tracks_url = format!(
        "https://api-v2.soundcloud.com/search/tracks?q={}&client_id={}&limit=20",
        urlencoding(&params.q),
        cid
    );
    let users_url = format!(
        "https://api-v2.soundcloud.com/search/users?q={}&client_id={}&limit=6",
        urlencoding(&params.q),
        cid
    );

    let (tracks_res, users_res) = tokio::join!(
        state.http.get(&tracks_url).send(),
        state.http.get(&users_url).send()
    );

    let mut tracks = Vec::new();
    if let Ok(resp) = tracks_res {
        if let Ok(data) = resp.json::<Value>().await {
            if let Some(arr) = data["collection"].as_array() {
                tracks = arr.iter().map(map_track).collect();
            }
        }
    }

    let mut artists = Vec::new();
    if let Ok(resp) = users_res {
        if let Ok(data) = resp.json::<Value>().await {
            if let Some(arr) = data["collection"].as_array() {
                artists = arr
                    .iter()
                    .map(|u| {
                        let avatar = fix_artwork(&u["avatar_url"], "https://picsum.photos/seed/user/200");
                        let banner = u["visuals"]["visuals"][0]["visual_url"]
                            .as_str()
                            .unwrap_or(&avatar)
                            .to_string();
                        json!({
                            "id": u["id"].to_string(),
                            "name": u["username"].as_str().unwrap_or("Unknown"),
                            "avatar": avatar,
                            "banner": banner,
                            "followers": u["followers_count"].as_u64().unwrap_or(0),
                            "following": false
                        })
                    })
                    .collect();
            }
        }
    }

    (StatusCode::OK, Json(json!({ "tracks": tracks, "artists": artists })))
}

async fn api_artist(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let cid = match get_client_id(&state).await {
        Ok(id) => id,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e }))),
    };

    let user_url = format!("https://api-v2.soundcloud.com/users/{}?client_id={}", id, cid);
    let tracks_url = format!("https://api-v2.soundcloud.com/users/{}/tracks?client_id={}&limit=20", id, cid);
    let albums_url = format!("https://api-v2.soundcloud.com/users/{}/playlists?client_id={}&limit=10", id, cid);

    let (u_res, t_res, a_res) = tokio::join!(
        state.http.get(&user_url).send(),
        state.http.get(&tracks_url).send(),
        state.http.get(&albums_url).send()
    );

    let u: Value = match u_res {
        Ok(r) => r.json().await.unwrap_or(json!({})),
        Err(_) => return (StatusCode::NOT_FOUND, Json(json!({ "error": "Исполнитель не найден" }))),
    };

    let avatar = fix_artwork(&u["avatar_url"], "https://picsum.photos/seed/user/200");
    let banner = u["visuals"]["visuals"][0]["visual_url"]
        .as_str()
        .unwrap_or(&avatar)
        .to_string();

    let tracks: Vec<Value> = match t_res {
        Ok(r) => r
            .json::<Value>()
            .await
            .ok()
            .and_then(|v| v["collection"].as_array().cloned())
            .unwrap_or_default()
            .iter()
            .map(map_track)
            .collect(),
        Err(_) => vec![],
    };

    let albums: Vec<Value> = match a_res {
        Ok(r) => r
            .json::<Value>()
            .await
            .ok()
            .and_then(|v| v["collection"].as_array().cloned())
            .unwrap_or_default()
            .iter()
            .map(|p| {
                json!({
                    "id": p["id"].to_string(),
                    "title": p["title"].as_str().unwrap_or("Плейлист"),
                    "cover": fix_artwork(&p["artwork_url"], &avatar)
                })
            })
            .collect(),
        Err(_) => vec![],
    };

    (
        StatusCode::OK,
        Json(json!({
            "id": id,
            "name": u["username"].as_str().unwrap_or("Unknown"),
            "avatar": avatar,
            "banner": banner,
            "followers": u["followers_count"].as_u64().unwrap_or(0),
            "following": false,
            "tracks": tracks,
            "albums": albums
        })),
    )
}

async fn api_stream(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Response {
    let cid = match get_client_id(&state).await {
        Ok(c) => c,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, e).into_response(),
    };

    let track_url = format!("https://api-v2.soundcloud.com/tracks/{}?client_id={}", id, cid);
    let track: Value = match state.http.get(&track_url).send().await {
        Ok(r) => r.json().await.unwrap_or(json!({})),
        Err(e) => return (StatusCode::BAD_GATEWAY, e.to_string()).into_response(),
    };

    let transcodings = match track["media"]["transcodings"].as_array() {
        Some(arr) => arr,
        None => return (StatusCode::NOT_FOUND, "Нет аудиопотока").into_response(),
    };

    let chosen = transcodings
        .iter()
        .find(|t| t["format"]["protocol"].as_str() == Some("progressive"))
        .or_else(|| transcodings.first());

    let transcoding_url = match chosen.and_then(|t| t["url"].as_str()) {
        Some(u) => format!("{}?client_id={}", u, cid),
        None => return (StatusCode::NOT_FOUND, "URL потока не найден").into_response(),
    };

    let stream_info: Value = match state.http.get(&transcoding_url).send().await {
        Ok(r) => r.json().await.unwrap_or(json!({})),
        Err(e) => return (StatusCode::BAD_GATEWAY, e.to_string()).into_response(),
    };

    let final_url = match stream_info["url"].as_str() {
        Some(u) => u,
        None => return (StatusCode::NOT_FOUND, "Ссылка на аудио не получена").into_response(),
    };

    match state.http.get(final_url).send().await {
        Ok(resp) => {
            let content_type = resp
                .headers()
                .get(header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .unwrap_or("audio/mpeg")
                .to_string();

            let mut headers = HeaderMap::new();
            headers.insert(header::CONTENT_TYPE, content_type.parse().unwrap());
            headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, "*".parse().unwrap());

            let body = Body::from_stream(resp.bytes_stream());
            (StatusCode::OK, headers, body).into_response()
        }
        Err(e) => (StatusCode::BAD_GATEWAY, e.to_string()).into_response(),
    }
}

async fn api_me(
    State(state): State<AppState>,
    Query(params): Query<AuthQuery>,
) -> impl IntoResponse {
    let cid = match get_client_id(&state).await {
        Ok(c) => c,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e }))),
    };

    let auth = format!("OAuth {}", params.token.trim());
    let me_res = state
        .http
        .get(format!("https://api-v2.soundcloud.com/me?client_id={}", cid))
        .header("Authorization", &auth)
        .send()
        .await;

    let me: Value = match me_res {
        Ok(r) if r.status().is_success() => r.json().await.unwrap_or(json!({})),
        _ => return (StatusCode::UNAUTHORIZED, Json(json!({ "error": "Неверный токен" }))),
    };

    let uid = me["id"].to_string();
    let likes_url = format!("https://api-v2.soundcloud.com/users/{}/track_likes?client_id={}&limit=25", uid, cid);
    let pls_url = format!("https://api-v2.soundcloud.com/users/{}/playlists?client_id={}&limit=15", uid, cid);

    let (l_res, p_res) = tokio::join!(
        state.http.get(&likes_url).header("Authorization", &auth).send(),
        state.http.get(&pls_url).header("Authorization", &auth).send()
    );

    let likes: Vec<Value> = match l_res {
        Ok(r) => r
            .json::<Value>()
            .await
            .ok()
            .and_then(|v| v["collection"].as_array().cloned())
            .unwrap_or_default()
            .iter()
            .filter_map(|item| item.get("track").map(map_track))
            .collect(),
        Err(_) => vec![],
    };

    let avatar = fix_artwork(&me["avatar_url"], "https://picsum.photos/seed/account/200");
    let playlists: Vec<Value> = match p_res {
        Ok(r) => r
            .json::<Value>()
            .await
            .ok()
            .and_then(|v| v["collection"].as_array().cloned())
            .unwrap_or_default()
            .iter()
            .map(|p| {
                json!({
                    "id": p["id"].to_string(),
                    "title": p["title"].as_str().unwrap_or("Плейлист"),
                    "cover": fix_artwork(&p["artwork_url"], &avatar)
                })
            })
            .collect(),
        Err(_) => vec![],
    };

    (
        StatusCode::OK,
        Json(json!({
            "loggedIn": true,
            "name": me["username"].as_str().unwrap_or("User"),
            "avatar": avatar,
            "followers": me["followers_count"].as_u64().unwrap_or(0),
            "following": me["followings_count"].as_u64().unwrap_or(0),
            "likes": likes,
            "playlists": playlists,
            "history": []
        })),
    )
}

fn urlencoding(s: &str) -> String {
    s.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => (b as char).to_string(),
            b' ' => "%20".to_string(),
            _ => format!("%{:02X}", b),
        })
        .collect()
}

async fn api_download(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Response {
    let mut resp = api_stream(State(state), Path(id.clone())).await;
    resp.headers_mut().insert(
        header::CONTENT_DISPOSITION,
        format!("attachment; filename=\"track_{}.mp3\"", id).parse().unwrap(),
    );
    resp
}

async fn api_artist_tab(
    State(state): State<AppState>,
    Path((id, tab)): Path<(String, String)>,
) -> impl IntoResponse {
    let cid = match get_client_id(&state).await {
        Ok(c) => c,
        Err(e) => return (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e }))),
    };

    let url = match tab.as_str() {
        "likes" => format!("https://api-v2.soundcloud.com/users/{}/track_likes?client_id={}&limit=25", id, cid),
        "reposts" => format!("https://api-v2.soundcloud.com/stream/users/{}/reposts?client_id={}&limit=25", id, cid),
        "albums" => format!("https://api-v2.soundcloud.com/users/{}/albums?client_id={}&limit=20", id, cid),
        "playlists" => format!("https://api-v2.soundcloud.com/users/{}/playlists_without_albums?client_id={}&limit=20", id, cid),
        "followers" => format!("https://api-v2.soundcloud.com/users/{}/followers?client_id={}&limit=25", id, cid),
        "followings" => format!("https://api-v2.soundcloud.com/users/{}/followings?client_id={}&limit=25", id, cid),
        _ => return (StatusCode::BAD_REQUEST, Json(json!({ "items": [] }))),
    };

    let data: Value = match state.http.get(&url).send().await {
        Ok(r) => r.json().await.unwrap_or(json!({})),
        Err(_) => return (StatusCode::OK, Json(json!({ "items": [] }))),
    };

    let arr = data["collection"].as_array().cloned().unwrap_or_default();
    let items: Vec<Value> = match tab.as_str() {
        "likes" | "reposts" => arr
            .iter()
            .filter_map(|x| x.get("track").filter(|t| !t.is_null()).map(map_track))
            .collect(),
        "albums" | "playlists" => arr
            .iter()
            .map(|p| json!({
                "id": p["id"].to_string(),
                "title": p["title"].as_str().unwrap_or("Плейлист"),
                "cover": fix_artwork(&p["artwork_url"], "https://picsum.photos/seed/pl/300"),
                "count": p["track_count"].as_u64().unwrap_or(0)
            }))
            .collect(),
        "followers" | "followings" => arr
            .iter()
            .map(|u| json!({
                "id": u["id"].to_string(),
                "name": u["username"].as_str().unwrap_or("Unknown"),
                "avatar": fix_artwork(&u["avatar_url"], "https://picsum.photos/seed/u/200"),
                "followers": u["followers_count"].as_u64().unwrap_or(0)
            }))
            .collect(),
        _ => vec![],
    };

    (StatusCode::OK, Json(json!({ "items": items })))
}

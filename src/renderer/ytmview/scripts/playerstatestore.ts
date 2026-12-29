import ytmhook from "./ytmhook";
import protectedapimanager from "./protectedapimanager";

function getLikeStatus() {
  try {
    const ytmStore = ytmhook.ytmStateStore.store;
    const state = ytmStore.getState();

    let status = "INDIFFERENT";
    if (
      state.playerPage &&
      state.playerPage.playerOverlay &&
      state.playerPage.playerOverlay.playerOverlayRenderer
    ) {
      if (state.playerPage.playerOverlay.playerOverlayRenderer.actions) {
        status =
          state.playerPage.playerOverlay.playerOverlayRenderer.actions[0]
            .likeButtonRenderer.likeStatus;
      } else if (
        state.playerPage.playerOverlay.playerOverlayRenderer.videoActionBar
      ) {
        // New player bar
        const actionBar =
          state.playerPage.playerOverlay.playerOverlayRenderer.videoActionBar;
        const viewModel =
          actionBar.videoActionBarViewModel.buttons[0].buttonViewModel
            .segmentedLikeDislikeButtonViewModel;
        status =
          viewModel.likeButtonViewModel.likeButtonViewModel.likeStatusEntity
            .likeStatus;
      }
    }
    return status;
  } catch (err) {
    console.error("[ytmd-err(getLikeStatus)]", err);
    return null;
  }
}

async function remapThumbnailsToDataUrl(thumbnails: any[]) {
  for (const thumbnail of thumbnails) {
    if (thumbnail.url) {
      try {
        // YTM utilizes CacheStorage and more specifically for thumbnails it's from `caches.open("yt-player-local-img:${yt.config_.DATASYNC_ID}")`
        const response = await caches.match(thumbnail.url);
        if (response && response.ok) {
          const blob = await response.blob();
          const dataUrl = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });
          thumbnail.url = dataUrl;
        }
      } catch (err) {
        console.error(
          "[ytmd-err(sendVideoData)] Could not update thumbnail url to data url",
          err,
        );
      }
    }
  }
}

export default function init() {
  const playerStateApi = protectedapimanager.createOrGetAPI("PlayerState");
  const ytmStore = ytmhook.ytmStateStore.store;
  //const playerBar = ytmhook.ytmPlayerController;
  const playerApi = ytmhook.ytmPlayerController.playerApi;

  let lastQueueRef: unknown = undefined;
  let lastLikeStatus: unknown = undefined;
  let lastVolume: unknown = undefined;
  let lastMuted: unknown = undefined;
  let lastAdPlaying: unknown = undefined;

  async function sendStoreState(force = false) {
    // We don't want to see everything in the store as there can be some sensitive data so we only send what's necessary to operate
    const state = ytmStore.getState();

    const videoId = playerApi.getPlayerResponse()?.videoDetails?.videoId;
    const defaultLikeStatus = getLikeStatus() ?? "UNKNOWN";
    const storeLikeStatus = videoId
      ? state.likeStatus?.videos?.[videoId]
      : undefined;

    const likeStatus = storeLikeStatus ? storeLikeStatus : defaultLikeStatus;
    const volume = state.player.volume;
    const adPlaying = state.player.adPlaying;
    const muted = state.player.muted;

    if (
      !force &&
      state.queue === lastQueueRef &&
      likeStatus === lastLikeStatus &&
      volume === lastVolume &&
      muted === lastMuted &&
      adPlaying === lastAdPlaying
    ) {
      return;
    }

    lastQueueRef = state.queue;
    lastLikeStatus = likeStatus;
    lastVolume = volume;
    lastMuted = muted;
    lastAdPlaying = adPlaying;

    playerStateApi.postMessage(
      "updateFromStore",
      state.queue,
      likeStatus,
      volume,
      muted,
      adPlaying,
    );
  }

  async function sendVideoData() {
    try {
      const state = ytmStore.getState();
      const rawVideoDetails = playerApi.getPlayerResponse()?.videoDetails;
      if (!rawVideoDetails) return;
      const videoDetails = structuredClone(rawVideoDetails);
      const playlistId = playerApi.getPlaylistId();
      let album: any | null = null;
      let hasFullMetadata = false;

      const queueItems = state.queue?.items ?? [];
      const selectedItemIndex = queueItems.findIndex((item) => {
        return (
          item?.playlistPanelVideoRenderer?.selected ??
          item?.playlistPanelVideoWrapperRenderer?.primaryRenderer
            ?.playlistPanelVideoRenderer?.selected
        );
      });
      let currentItem = queueItems[selectedItemIndex];
      currentItem =
        currentItem?.playlistPanelVideoRenderer ??
        currentItem?.playlistPanelVideoWrapperRenderer?.primaryRenderer
          ?.playlistPanelVideoRenderer;
      if (currentItem !== null && currentItem !== undefined) {
        hasFullMetadata = true;

        // Fill out video details with better information
        if (currentItem.title?.runs) {
          videoDetails.title = currentItem.title.runs.map((v) => v.text).join(""); // Can contain featuring text which isn't in player response
        }
        if (currentItem.thumbnail) {
          videoDetails.thumbnail = structuredClone(currentItem.thumbnail); // Can contain more thumbnails than player response
        }

        // Maybe obtain the album information from a text run
        const runs = currentItem.longBylineText?.runs ?? [];
        for (let i = 0; i < runs.length; i++) {
          const item = runs[i];
          if (
            item?.navigationEndpoint?.browseEndpoint
              ?.browseEndpointContextSupportedConfigs
              ?.browseEndpointContextMusicConfig?.pageType ===
            "MUSIC_PAGE_TYPE_ALBUM"
          ) {
            album = {
              id: item.navigationEndpoint.browseEndpoint.browseId,
              text: item.text,
            };
          }
        }
      }

      const defaultLikeStatus = getLikeStatus() ?? "UNKNOWN";
      const storeLikeStatus = state.likeStatus?.videos?.[videoDetails.videoId];

      const likeStatus = storeLikeStatus ? storeLikeStatus : defaultLikeStatus;

      // Check if offline then convert the thumbnail url to data url if possible
      //
      // This provides a quality of life where at least when something is currently playing and we're offline the media service
      // or anything that may present the currently playing media thumbnail has something tangible to work with
      const networkStatusManager =
        window["yt"]?.networkStatusManager?.instance?.sharedNetworkStatusManager;
      if (networkStatusManager && !networkStatusManager.isNetworkAvailable()) {
        await remapThumbnailsToDataUrl(videoDetails.thumbnail?.thumbnails ?? []);
      }

      playerStateApi.postMessage(
        "updateVideoDetails",
        videoDetails,
        playlistId,
        album,
        likeStatus,
        hasFullMetadata,
      );
    } catch (err) {
      console.error("[ytmd-err(sendVideoData)]", err);
    }
  }

  function hydrateApplicationState() {
    sendStoreState(true);

    const progressState = playerApi.getProgressState();
    playerStateApi.postMessage("updateVideoProgress", progressState.current);

    const videoState = playerApi.getPlayerState();
    playerStateApi.postMessage("updateVideoState", videoState);

    sendVideoData();
  }

  // It is mandatory that try catch be used within these so that we handle errors for YTMD and not throw them back to YTM
  playerApi.addEventListener("onVideoProgress", (progress) => {
    try {
      playerStateApi.postMessage("updateVideoProgress", progress);
    } catch (err) {
      console.error("[ytmd-err(playerApi.onVideoProgress)]", err);
    }
  });
  playerApi.addEventListener("onStateChange", (state) => {
    try {
      playerStateApi.postMessage("updateVideoState", state);
    } catch (err) {
      console.error("[ytmd-err(playerApi.onStateChange)]", err);
    }
  });
  playerApi.addEventListener("onVideoDataChange", (event) => {
    try {
      if (event.playertype === 1) {
        if (event.type === "newdata") {
          playerStateApi.postMessage("playerSignal", "NEW_PLAYBACK");
        }

        if (event.type === "dataloaded" || event.type === "dataupdated") {
          sendVideoData();
        }
      }
    } catch (err) {
      console.error("[ytmd-err(playerApi.onVideoDataChange)]", err);
    }
  });
  ytmStore.subscribe(() => {
    try {
      sendStoreState();
    } catch (err) {
      console.error("[ytmd-err(stateStore.subscribe)]", err);
    }
  });
  window.addEventListener("yt-action", (e: any) => {
    try {
      const actionName = e.detail?.actionName;
      if (actionName === "yt-service-request") {
        if (e.detail?.args?.[1]?.createPlaylistServiceEndpoint) {
          const title = e.detail?.args?.[2]?.create_playlist_title;
          const returnValue = e.detail?.returnValue;
          returnValue?.[0]?.ajaxPromise
            ?.then((response) => {
              const id = response?.data?.playlistId;
              if (id) {
                playerStateApi.postMessage("playlistCreated", {
                  title,
                  id,
                });
              }
            })
            ?.catch((err) => {
              console.error("[ytmd-err(yt-action.createPlaylist)]", err);
            });
        }
      } else if (actionName === "yt-handle-playlist-deletion-command") {
        const playlistId =
          e.detail?.args?.[0]?.handlePlaylistDeletionCommand?.playlistId;
        if (playlistId) {
          playerStateApi.postMessage("playlistDeleted", playlistId);
        }
      }
    } catch (err) {
      console.error("[ytmd-err(yt-action)]", err);
    }
  });

  try {
    hydrateApplicationState();
  } catch {
    /* empty */
  }
}

export async function waitForYTMPlayerApiReady() {
  const playerApi = ytmhook.ytmPlayerController.playerApi;

  await new Promise<void>((resolve) => {
    const interval = setInterval(async () => {
      const playerApiReady: boolean = playerApi.isReady();

      if (playerApiReady) {
        clearInterval(interval);
        resolve();
      }
    }, 250);
  });
}

import {
  Notification,
  NotificationConstructorOptions,
  nativeImage,
} from "electron";
import https from "https";
import Integration from "../integration";
import {
  PlayerState,
  Thumbnail,
  VideoDetails,
  VideoState,
} from "~shared/playerstatestore/types";
import PlayerStateStore from "../../services/playerstatestore";

// Visualiser - https://apps.microsoft.com/store/detail/notifications-visualizer/9NBLGGH5XSL1?hl=en-gb&gl=gb&rtc=1
// Documentation / Examples - https://learn.microsoft.com/en-us/windows/apps/design/shell/tiles-and-notifications/adaptive-interactive-toasts?tabs=xml

function getLowestResThumbnail(thumbnails: Thumbnail[]) {
  let currentWidth = 1024;
  let currentHeight = 1024;
  let url: string | null = null;
  for (const thumbnail of thumbnails) {
    // If the thumbnail is smaller than the current one, but bigger than 100x100
    if (
      thumbnail.width < currentWidth &&
      thumbnail.height < currentHeight &&
      thumbnail.width > 100 &&
      thumbnail.height > 100
    ) {
      currentWidth = thumbnail.width;
      currentHeight = thumbnail.height;
      url = thumbnail.url;
    }
  }
  return url;
}

function displayNotification(
  videoDetails: VideoDetails,
  imageDataUrl: string | null,
) {
  const notificationData: NotificationConstructorOptions = {
    title: videoDetails.title,
    body: videoDetails.author,
    silent: true,
    urgency: "low", // Linux only
  };

  if (imageDataUrl !== null) {
    const notificationImage = nativeImage.createFromDataURL(imageDataUrl);
    notificationData.icon = notificationImage;
  }

  const notification = new Notification(notificationData);
  notification.show();
  setTimeout(() => {
    notification.close();
  }, 5 * 1000);
}

const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024;

/**
 * Fetches an image URL and returns a data URL string.
 */
function getUrlContents(url: string) {
  if (url.startsWith("data:image/")) {
    return Promise.resolve(url);
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return Promise.reject(new Error("Invalid thumbnail URL"));
  }
  if (parsed.protocol !== "https:") {
    return Promise.reject(new Error("Refusing non-HTTPS thumbnail URL"));
  }

  return new Promise<string>((resolve, reject) => {
    const request = https.get(parsed, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error(`Thumbnail request failed with status ${res.statusCode}`));
        return;
      }

      const rawMime = res.headers["content-type"]?.split(";")[0]?.trim();
      const mime = rawMime && rawMime.startsWith("image/") ? rawMime : "image/jpeg";
      const data: Array<Buffer> = [];
      let totalBytes = 0;

      res.on("data", (chunk: Buffer) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_THUMBNAIL_BYTES) {
          request.destroy(new Error("Thumbnail response exceeded size limit"));
          return;
        }
        data.push(chunk);
      });

      res.on("end", () => {
        resolve(`data:${mime};base64,${Buffer.concat(data).toString("base64")}`);
      });
      res.on("error", (err) => {
        reject(err);
      });
    });

    request.setTimeout(5000, () => {
      request.destroy(new Error("Thumbnail request timed out"));
    });
    request.on("error", function (e) {
      reject(e);
    });
  });
}

export default class NowPlayingNotifications extends Integration {
  public name = "NowPlayingNotifications";
  public storeEnableProperty: Integration["storeEnableProperty"] =
    "general.showNotificationOnSongChange";
  public override disableFlags = ["disable_now_playing_notifications"];

  private lastDetails: VideoDetails | null = null;
  private playerStateFunction: ((state: PlayerState) => void) | null = null;

  private async updateVideoDetails(state: PlayerState): Promise<void> {
    if (!this.isEnabled) {
      return;
    }

    if (state.videoDetails && state.trackState === VideoState.Playing) {
      if (this.lastDetails && this.lastDetails.id === state.videoDetails.id) {
        return;
      }

      this.lastDetails = state.videoDetails;

      if (
        state.videoDetails.thumbnails &&
        state.videoDetails.thumbnails.length > 0
      ) {
        const thumbnailUrl = getLowestResThumbnail(
          state.videoDetails.thumbnails,
        );
        if (thumbnailUrl) {
          try {
            const data = await getUrlContents(thumbnailUrl);
            displayNotification(state.videoDetails, data);
          } catch {
            displayNotification(state.videoDetails, null);
          }
        } else {
          displayNotification(state.videoDetails, null);
        }
      } else {
        displayNotification(state.videoDetails, null);
      }
    }
  }

  public onSetup() {}

  public onEnabled() {
    this.playerStateFunction = (state: PlayerState) => {
      void this.updateVideoDetails(state).catch(() => {});
    };

    const playerStateStore = this.getService(PlayerStateStore);
    playerStateStore.on("state-changed", this.playerStateFunction);
  }

  public onDisabled(): void {
    const playerStateStore = this.getService(PlayerStateStore);
    if (this.playerStateFunction) {
      playerStateStore.off("state-changed", this.playerStateFunction);
      this.playerStateFunction = null;
    }
    this.lastDetails = null;
  }
}

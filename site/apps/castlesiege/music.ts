import type { OS } from "../host/os";
import { errorMessage } from "../lib/open";
import type { Song, SongPlayer } from "../music/engine";
import theme from "./castlesiege-theme.trk?url&no-inline";
import victory from "./castlesiege-victory.trk?url&no-inline";

export { theme as THEME, victory as VICTORY };

export class Music {
  private ctl?: AbortController;
  private player?: SongPlayer;
  private song!: Song;
  current?: string;

  constructor(private os: OS) {}

  async play(url: string): Promise<void> {
    if (url === this.current) return;
    this.stop();
    this.current = url;
    this.ctl = new AbortController();
    const { signal } = this.ctl;
    try {
      const { loadSong, SongPlayer } = await import("../music/engine");
      if (signal.aborted) return;
      const song = await loadSong(url, signal);
      if (signal.aborted) return;
      this.song = song;
      this.player ??= new SongPlayer(() => this.song);
      this.player.play({ mode: "song", loop: url === theme });
    } catch (err) {
      if (signal.aborted) return;
      this.stop();
      this.os.log("warn", "castlesiege music:", errorMessage(err));
    }
  }

  wake(): void {
    this.player?.wake();
  }

  stop(): void {
    if (!this.ctl) return;
    this.ctl.abort();
    this.ctl = undefined;
    this.current = undefined;
    this.player?.stop();
  }

  dispose(): void {
    this.ctl?.abort();
    this.player?.dispose();
  }
}

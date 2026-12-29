<script lang="ts">
  import { onMount } from 'svelte';
  import jsQR from 'jsqr';

  let { gefunden, fehlt }: { gefunden: (text: string) => boolean; fehlt: () => void } = $props();
  let video: HTMLVideoElement;

  onMount(() => {
    let fertig = false;
    let strom: MediaStream | undefined;
    let takt: ReturnType<typeof setTimeout>;
    const flaeche = document.createElement('canvas');

    function schauen() {
      if (fertig) return;
      if (video.videoWidth) {
        flaeche.width = video.videoWidth;
        flaeche.height = video.videoHeight;
        const stift = flaeche.getContext('2d', { willReadFrequently: true })!;
        stift.drawImage(video, 0, 0);
        const { data, width, height } = stift.getImageData(0, 0, flaeche.width, flaeche.height);
        const text = jsQR(data, width, height)?.data;
        if (text && gefunden(text)) return;
      }
      takt = setTimeout(schauen, 200);
    }

    async function start() {
      strom = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (fertig) return strom.getTracks().forEach((s) => s.stop());
      video.srcObject = strom;
      await video.play();
      schauen();
    }
    start().catch(() => !fertig && fehlt());

    return () => {
      fertig = true;
      clearTimeout(takt);
      strom?.getTracks().forEach((s) => s.stop());
    };
  });
</script>

<video bind:this={video} muted playsinline aria-label="Kamerabild"></video>

<style>
  video { display: block; width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 20px; background: black; }
</style>

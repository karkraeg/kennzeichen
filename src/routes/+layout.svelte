<script lang="ts">
  import '@fontsource/barlow/latin-400.css';
  import '@fontsource/barlow/latin-500.css';
  import '@fontsource/barlow/latin-600.css';
  import '@fontsource/barlow-condensed/latin-500.css';
  import '@fontsource/barlow-condensed/latin-600.css';
  import '@fontsource/barlow-condensed/latin-700.css';
  import '#lib/ui/tokens.css';
  let { children } = $props();
</script>

{@render children()}

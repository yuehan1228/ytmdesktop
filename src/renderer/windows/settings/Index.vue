<script setup lang="ts">
import TitleBar from "../../components/TitleBar.vue";
import Settings from "./Settings.vue";
import { useI18n } from "../../composables/useI18n";

const { t } = useI18n();
</script>

<template>
  <div class="container">
    <TitleBar
      class="titlebar"
      :title="t('titlebar.settings')"
      icon="settings"
    />
    <Suspense>
      <Settings class="settings" />
    </Suspense>
  </div>
</template>

<style scoped>
.settings {
  border-top: 1px solid #212121;
  background-color: #000000;
  height: calc(100% - 36px);
}

.container {
  width: 100%;
  height: 100%;
  background-color: #000000;
}
</style>

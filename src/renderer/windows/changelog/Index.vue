<script setup lang="ts">
import TitleBar from "../../components/TitleBar.vue";
import Changelog from "./Changelog.vue";
import { useI18n } from "../../composables/useI18n";

const { t } = useI18n();
</script>

<template>
  <div class="container">
    <TitleBar class="titlebar" :title="t('titlebar.changelog')" icon="news" />
    <Suspense>
      <Changelog class="changelog" />
    </Suspense>
  </div>
</template>

<style scoped>
.container {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
}

.changelog {
  flex: 1;
  min-height: 0;
}
</style>

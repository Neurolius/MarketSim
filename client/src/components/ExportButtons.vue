<script setup>
import { computed } from "vue";
import axios from "axios";
import AppIcon from "@/components/AppIcon.vue";

const props = defineProps({
  small: {
    type: Boolean,
    default: true,
  },
  url: {
    type: String,
    required: true,
  },
  params: {
    type: Object,
    default: () => ({}),
  },
});

const exportUrl = computed(() =>
  axios.getUri({ url: props.url, params: props.params }),
);
</script>

<template>
  <div class="export-buttons">
    <a
      class="btn btn-secondary"
      :class="{ 'btn-sm': small }"
      :href="exportUrl"
      download
    >
      <AppIcon name="download" />
      Excel
    </a>
  </div>
</template>

<style scoped>
.export-buttons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
}
</style>

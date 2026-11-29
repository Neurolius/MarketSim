export function toFormData(data) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value)) {
      value.forEach((item) => formData.append(key, item));
    } else if (value !== null && value !== undefined && value !== "") {
      formData.append(key, value);
    }
  }
  return formData;
}

function errorMessages(data) {
  if (typeof data === "string") return [data];
  if (!data || typeof data !== "object") return [];
  return Object.values(data).flatMap(errorMessages);
}

export function errorText(error, fallback = "Не удалось выполнить запрос") {
  const data = error.response?.data;
  if (!data || typeof data !== "object") return fallback;
  return errorMessages(data?.detail ?? data).join(" ") || fallback;
}

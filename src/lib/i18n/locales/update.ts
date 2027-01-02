import type { Locale } from "../types";

/** What the app says about its own version (components/Updates.tsx). */
export const UPDATE_TEXT: Record<
	Locale,
	{
		section: string;
		ready: string;
		apply: string;
		applying: string;
		later: string;
		check: string;
		checking: string;
		downloading: string;
		current: string;
		failed: string;
	}
> = {
	en: {
		section: "App version",
		ready: "A new version is ready.",
		apply: "Update",
		applying: "Updating…",
		later: "Later",
		check: "Check for updates",
		checking: "Checking…",
		downloading: "Downloading a new version…",
		current: "This is the newest version.",
		failed: "Could not check. Try again when you are online.",
	},
	ar: {
		section: "إصدار التطبيق",
		ready: "إصدار جديد جاهز.",
		apply: "تحديث",
		applying: "جارٍ التحديث…",
		later: "لاحقًا",
		check: "البحث عن تحديث",
		checking: "جارٍ البحث…",
		downloading: "جارٍ تنزيل إصدار جديد…",
		current: "هذا أحدث إصدار.",
		failed: "تعذّر البحث. أعد المحاولة عند الاتصال بالإنترنت.",
	},
	id: {
		section: "Versi aplikasi",
		ready: "Versi baru sudah siap.",
		apply: "Perbarui",
		applying: "Memperbarui…",
		later: "Nanti",
		check: "Periksa pembaruan",
		checking: "Memeriksa…",
		downloading: "Mengunduh versi baru…",
		current: "Ini versi terbaru.",
		failed: "Gagal memeriksa. Coba lagi saat Anda online.",
	},
};

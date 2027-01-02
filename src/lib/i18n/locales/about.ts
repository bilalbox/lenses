import type { Locale } from "../types";

/** Copy for the About section in Settings (components/AboutSection.tsx). */
export const ABOUT_TEXT: Record<
	Locale,
	{
		heading: string;
		feedbackTitle: string;
		feedbackHint: string;
		privacy: string;
		reportKeep: string;
		reportWrite: string;
	}
> = {
	en: {
		heading: "About",
		feedbackTitle: "Send feedback",
		feedbackHint: "Report a mistake or share an idea.",
		privacy: "Everything stays on this device. No account or tracking.",
		reportKeep: "Details for the developer. Please leave them as they are:",
		reportWrite: ">>> Write here what happened and what you expected: <<<",
	},
	ar: {
		heading: "حول التطبيق",
		feedbackTitle: "إرسال ملاحظة",
		feedbackHint: "أبلغ عن خطأ أو شارك اقتراحًا.",
		privacy: "تبقى بياناتك على جهازك فقط. دون حساب أو تتبّع.",
		reportKeep: "تفاصيل للمطوّر. يرجى تركها كما هي:",
		reportWrite: ">>> اكتب هنا ما حدث وما كنت تتوقعه: <<<",
	},
	id: {
		heading: "Tentang",
		feedbackTitle: "Kirim masukan",
		feedbackHint: "Laporkan kesalahan atau sampaikan saran.",
		privacy: "Semuanya tetap di perangkat ini. Tanpa akun atau pelacakan.",
		reportKeep: "Detail untuk pengembang. Biarkan apa adanya:",
		reportWrite:
			">>> Tulis di sini apa yang terjadi dan yang Anda harapkan: <<<",
	},
};

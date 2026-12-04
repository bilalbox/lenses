import type { BalaghaFigure, VerseBalagha } from "../lib/balaghaTypes";
import { useI18n } from "../lib/i18n/I18nContext";

interface Props {
	data: VerseBalagha;
	onSelectWord?: (wordIndex: number) => void;
}

function FigurePillars({
	fig,
	labels,
}: {
	fig: BalaghaFigure;
	labels: { subject: string; image: string; tool: string; ground: string };
}) {
	const entries = [
		{ key: "subject", label: labels.subject, value: fig.pillars.subject },
		{ key: "image", label: labels.image, value: fig.pillars.image },
		{ key: "tool", label: labels.tool, value: fig.pillars.tool },
		{ key: "ground", label: labels.ground, value: fig.pillars.ground },
	].filter((e) => Boolean(e.value));

	return (
		<div className="balagha-pillars-grid" dir="rtl" lang="ar">
			{entries.map((e) => (
				<div key={e.key} className="balagha-pillar">
					<span className="balagha-pillar-label">{e.label}</span>
					<span className="balagha-pillar-value">{e.value}</span>
				</div>
			))}
		</div>
	);
}

function FigureMore({ fig }: { fig: BalaghaFigure }) {
	const hasTypes = Boolean(fig.types?.length);
	const hasSyntax = Boolean(fig.syntax?.effect);
	const hasScholars = Boolean(fig.scholars?.length);
	if (!hasTypes && !hasSyntax && !hasScholars) return null;

	return (
		<details className="balagha-more">
			<summary>التفصيل البلاغي وأقوال المفسرين</summary>
			<div className="balagha-more-body" dir="rtl" lang="ar">
				{fig.types?.map((item, idx) => (
					<div key={`${item.label}-${idx}`} className="balagha-type-reason">
						<strong>{item.label}:</strong> <span>{item.reason}</span>
					</div>
				))}
				{fig.syntax?.effect ? (
					<div className="balagha-syntax-note">
						<strong>الأثر النحوي:</strong> <span>{fig.syntax.effect}</span>
					</div>
				) : null}
				{fig.scholars?.map((s, idx) => (
					<div key={`${s.scholar}-${idx}`} className="balagha-scholar-item">
						<strong>
							{s.scholar} ({s.book}):
						</strong>{" "}
						<span>{s.insight}</span>
					</div>
				))}
			</div>
		</details>
	);
}

function FigureCard({
	fig,
	onSelectWord,
}: {
	fig: BalaghaFigure;
	onSelectWord?: (wordIndex: number) => void;
}) {
	const { formatNumber } = useI18n();
	const isSimile = fig.kind === "simile";
	const labels = isSimile
		? {
				kind: "تشبيه",
				subject: "المشبّه",
				image: "المشبّه به",
				tool: "الأداة",
				ground: "وجه الشبه",
			}
		: {
				kind: "استعارة",
				subject: "المستعار له",
				image: "المستعار منه",
				tool: "اللفظ المستعار",
				ground: "العلاقة / القرينة",
			};

	const firstWord = fig.spanWords?.[0];
	const firstQarinaWord = fig.qarinaWords?.[0];

	return (
		<article className="balagha-card">
			<div className="balagha-card-header">
				<div className="balagha-badges">
					<span className={`balagha-kind-badge is-${fig.kind}`}>
						{labels.kind}
					</span>
					{fig.mainType ? (
						<span className="balagha-type-badge" lang="ar" dir="rtl">
							{fig.mainType}
						</span>
					) : null}
				</div>
				<span className="balagha-effort-badge">{fig.effort}</span>
			</div>

			{fig.segment ? (
				<div className="balagha-segment-row" dir="rtl" lang="ar">
					{firstWord !== undefined ? (
						<button
							type="button"
							className="balagha-segment-btn"
							onClick={() => onSelectWord?.(firstWord)}
						>
							<span>﴿{fig.segment}﴾</span>
							<small>[{formatNumber(firstWord)}]</small>
						</button>
					) : (
						<span className="balagha-segment-text">﴿{fig.segment}﴾</span>
					)}
				</div>
			) : null}

			{fig.qarina ? (
				<div className="balagha-qarina-row" dir="rtl" lang="ar">
					<span className="balagha-qarina-label">القرينة:</span>
					{firstQarinaWord !== undefined ? (
						<button
							type="button"
							className="balagha-qarina-btn"
							onClick={() => onSelectWord?.(firstQarinaWord)}
						>
							{fig.qarina}
						</button>
					) : (
						<span className="balagha-qarina-text">{fig.qarina}</span>
					)}
				</div>
			) : null}

			<FigurePillars fig={fig} labels={labels} />

			{fig.domains || fig.functions?.length ? (
				<div className="balagha-meta-chips">
					{fig.domains?.source && fig.domains?.target ? (
						<span className="balagha-domain-chip">
							{fig.domains.source} → {fig.domains.target}
						</span>
					) : null}
					{fig.functions?.map((fn, idx) =>
						fn.tag ? (
							<span key={`${fn.tag}-${idx}`} className="balagha-func-chip">
								{fn.tag}
							</span>
						) : null,
					)}
				</div>
			) : null}

			<FigureMore fig={fig} />
		</article>
	);
}

export function BalaghaSection({ data, onSelectWord }: Props) {
	const figures = data.figures ?? [];
	const concepts = data.concepts ?? [];
	const relations = data.relations ?? [];

	return (
		<div className="balagha-section">
			{figures.map((fig, idx) => (
				<FigureCard
					key={`${fig.kind}-${idx}`}
					fig={fig}
					onSelectWord={onSelectWord}
				/>
			))}

			{concepts.length > 0 ? (
				<div className="balagha-concepts-block">
					<h4 className="balagha-subhead">Conceptual Metaphor Instances</h4>
					<div className="balagha-concepts-list">
						{concepts.map((c) => (
							<div key={c.id} className="balagha-concept-row">
								<span className="balagha-concept-snippet" dir="rtl" lang="ar">
									﴿{c.snippet}﴾
								</span>
								<div className="balagha-concept-tags">
									<span className="balagha-concept-tag">{c.figureType}</span>
									{c.conceptPair ? (
										<span className="balagha-concept-tag is-pair">
											{c.conceptPair}
										</span>
									) : null}
									{c.function ? (
										<span className="balagha-concept-tag">{c.function}</span>
									) : null}
									{c.valence ? (
										<span className="balagha-concept-tag">{c.valence}</span>
									) : null}
								</div>
							</div>
						))}
					</div>
				</div>
			) : null}

			{relations.length > 0 ? (
				<div className="balagha-relations-block">
					<h4 className="balagha-subhead">Intra-Verse Rhetorical Relations</h4>
					{relations.map((r, idx) => (
						<div key={`${r.type}-${idx}`} className="balagha-relation-card">
							<div className="balagha-relation-head">
								<strong>{r.type}</strong> · <span>{r.nature}</span>
							</div>
							{r.bridge ? (
								<p className="balagha-relation-ar" dir="rtl" lang="ar">
									{r.bridge}
								</p>
							) : null}
							{r.purpose ? (
								<p className="balagha-relation-ar" dir="rtl" lang="ar">
									{r.purpose}
								</p>
							) : null}
						</div>
					))}
				</div>
			) : null}
		</div>
	);
}

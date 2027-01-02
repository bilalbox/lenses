import { useI18n } from "../lib/i18n/I18nContext";
import type { Manifest } from "../lib/types";
import { resolveSources } from "../pwakit/sources";

export function SourcesPage({ manifest }: { manifest: Manifest }) {
	const { t } = useI18n();
	const byId = new Map(manifest.sources.map((source) => [source.id, source]));
	const sources = resolveSources(
		manifest.sources,
		(id) => t.sources.items?.[id],
		(id) => byId.get(id),
	);

	return (
		<article className="sources-page anim-soft-enter">
			<header className="page-intro">
				<h1>{t.sources.pageTitle}</h1>
				<p>{t.sources.intro}</p>
			</header>

			<section>
				<h2>{t.sources.coverageHeading}</h2>
				<p>{t.sources.coverageBody(manifest.stats)}</p>
			</section>

			<ul className="source-cards">
				{sources.map((source) => {
					const kindLabel =
						(source.kind && t.sources.kinds?.[source.kind]) || source.kind;
					const link = source.links[0];

					return (
						<li key={source.id}>
							<div className="source-card-header">
								<h3>{source.title}</h3>
								{kindLabel && (
									<span className="source-kind-pill">{kindLabel}</span>
								)}
							</div>
							{source.attribution && (
								<p className="source-attribution">{source.attribution}</p>
							)}
							{source.description && (
								<p className="source-description">{source.description}</p>
							)}
							{source.license && (
								<p className="source-license-line">
									<strong>{t.sources.licenseLabel}</strong> {source.license}
								</p>
							)}
							{link && (
								<a href={link.url} target="_blank" rel="noreferrer">
									{link.label} ↗
								</a>
							)}
						</li>
					);
				})}
			</ul>
		</article>
	);
}

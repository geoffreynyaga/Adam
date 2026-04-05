export const s3BaseUrl = process.env.REACT_APP_S3_ENDPOINT_URL || "";

export function resolveStaticAssetUrl(assetPath: string) {
	if (!s3BaseUrl || assetPath.startsWith('http://') || assetPath.startsWith('https://')) {
		return assetPath;
	}

	return `${s3BaseUrl.replace(/\/$/, '')}/${assetPath.replace(/^\//, '')}`;
}

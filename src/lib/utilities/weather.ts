import { join } from 'node:path';
import { URL, fileURLToPath } from 'node:url';
import type { LocaleKey, LocaleTFunction } from '@skyra/http-framework-i18n';
import { Identifiers, celsiusToKelvin, kilometersPerHourToMetersPerSecond, type CurrentCondition, type WeatherName } from '@skyra/weather-helpers';
import { Image, loadImage } from 'canvas-constructor/napi-rs';
import { PathAssets } from '#lib/common/constants';

export function getColors(name: WeatherName): WeatherTheme {
	switch (name) {
		case 'LightShowers':
		case 'LightSleetShowers':
		case 'LightSnowShowers':
		case 'LightRain':
		case 'LightSleet':
		case 'LightSnow':
		case 'HeavySnow':
		case 'HeavySnowShowers':
		case 'Cloudy':
		case 'Fog':
			return { background: '#2E2E2E', text: '#FAFAFA', theme: 'light' };
		case 'HeavyRain':
		case 'HeavyShowers':
		case 'VeryCloudy':
			return { background: '#EAEAEA', text: '#1F1F1F', theme: 'dark' };
		case 'PartlyCloudy':
		case 'Sunny':
			return { background: '#0096D6', text: '#FAFAFA', theme: 'light' };
		case 'ThunderyHeavyRain':
		case 'ThunderyShowers':
		case 'ThunderySnowShowers':
			return { background: '#99446B', text: '#FAFAFA', theme: 'light' };
		default:
			throw new Error(`Could not find weather name '${name}'.`);
	}
}

const PathWeather = fileURLToPath(new URL('./images/weather', PathAssets));
const getFileCache = new Map<WeatherName, Image>();
export async function getFile(name: WeatherName): Promise<Image> {
	const existing = getFileCache.get(name);
	if (existing !== undefined) return existing;

	const image = await loadImage(join(PathWeather, `${name}.png`));
	getFileCache.set(name, image);
	return image;
}

const getIconsCache = new Map<Theme, Icons>();
export async function getIcons(theme: Theme): Promise<Icons> {
	const existing = getIconsCache.get(theme);
	if (existing !== undefined) return existing;

	const [pointer, precipitation, temperature, visibility] = await Promise.all([
		loadImage(join(PathWeather, theme, 'pointer.png')),
		loadImage(join(PathWeather, theme, 'precipitation.png')),
		loadImage(join(PathWeather, theme, 'temperature.png')),
		loadImage(join(PathWeather, theme, 'visibility.png'))
	]);

	const icons: Icons = { pointer, precipitation, temperature, visibility };
	getIconsCache.set(theme, icons);
	return icons;
}

export function resolveCurrentConditionsImperial(conditions: CurrentCondition, t: LocaleTFunction): ResolvedConditions {
	return {
		precipitation: t('commands/weather:inches', { value: Number(conditions.precipInches) }),
		pressure: t('commands/weather:inches', { value: Number(conditions.pressureInches) }),
		temperature: t('commands/weather:temperatureFahrenheit', {
			value: Number(conditions.temp_F),
			feelsLike: Number(conditions.FeelsLikeF)
		}),
		visibility: t('commands/weather:miles', { value: Number(conditions.visibilityMiles) }),
		windSpeed: t('commands/weather:milesPerHour', { value: Number(conditions.windspeedMiles) })
	};
}

export function resolveCurrentConditionsMetric(
	conditions: CurrentCondition,
	t: LocaleTFunction,
	options: ConditionsOptions = {}
): ResolvedConditions {
	const si = options.si ?? false;
	const temperature = Number(conditions.temp_C);
	const windSpeed = Number(conditions.windspeedKmph);
	return {
		precipitation: t('commands/weather:millimeters', { value: Number(conditions.precipMM) }),
		pressure: t('commands/weather:pascal', { value: Number(conditions.pressure) }),
		temperature: si
			? t('commands/weather:temperatureKelvin', { value: celsiusToKelvin(temperature) })
			: t('commands/weather:temperatureCelsius', { value: temperature, feelsLike: Number(conditions.FeelsLikeC) }),
		visibility: t('commands/weather:kilometers', { value: Number(conditions.visibility) }),
		windSpeed: si
			? t('commands/weather:metersPerSecond', { value: kilometersPerHourToMetersPerSecond(windSpeed) })
			: t('commands/weather:kilometersPerHour', { value: windSpeed })
	};
}

export function identifiersToKeys(identifier: Identifiers): LocaleKey {
	switch (identifier) {
		case Identifiers.InvalidJsonBody:
			return 'commands/weather:invalidJsonBody';
		case Identifiers.UnknownLocation:
			return 'commands/weather:unknownLocation';
		case Identifiers.UnknownError:
			return 'commands/weather:unknownError';
		case Identifiers.AbortError:
			return 'commands/weather:abortError';
		case Identifiers.BlockedLocation:
			return 'commands/weather:blockedLocation';
		case Identifiers.RateLimited:
			return 'commands/weather:rateLimited';
		case Identifiers.RemoteServerError:
			return 'commands/weather:remoteServerError';
		case Identifiers.ServiceUnavailable:
			return 'commands/weather:serviceUnavailable';
	}
}

export interface ConditionsOptions {
	si?: boolean;
}

export type Theme = 'light' | 'dark';

export interface WeatherTheme {
	background: `#${string}`;
	text: `#${string}`;
	theme: Theme;
}

export interface ResolvedConditions {
	precipitation: string;
	pressure: string;
	temperature: string;
	visibility: string;
	windSpeed: string;
}

export interface Icons {
	pointer: Image;
	precipitation: Image;
	temperature: Image;
	visibility: Image;
}

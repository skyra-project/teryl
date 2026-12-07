import { Collection, type ReadonlyCollection } from '@discordjs/collection';
import { getT, loadedLocales, type LocaleKey, type LocaleTFunction } from '@skyra/http-framework-i18n';
import type { LocaleString } from 'discord-api-types/v10';
import { BigDecimal, div, eq, mul, pow, type Decimal } from '#lib/utilities/conversion/BigDecimal';
import { toSuperscript } from '#lib/utilities/conversion/superscript';
import { Formulas, TemperatureUnit } from '#lib/utilities/conversion/temperature';

export interface Formula {
	readonly from: (si: Decimal) => Decimal;
	readonly to: (value: Decimal) => Decimal;
}

export interface UnitOptions {
	/**
	 * The name of the unit, e.g. 'meter'.
	 */
	readonly name: LocaleKey;
	/**
	 * The symbol of the unit, e.g. 'm'.
	 */
	readonly symbol: string;
	/**
	 * The value of the unit, e.g. 1.
	 */
	readonly value: Decimal;
	/**
	 * The unit types this unit can be used for.
	 */
	readonly types: readonly UnitType[];
	/**
	 * Whether or not this unit supports prefixes.
	 * @default false
	 */
	readonly prefixes?: boolean;
	/**
	 * The formula to convert to and from the SI unit.
	 */
	readonly formulas?: Formula;
	/**
	 * The prefix to use for this unit, e.g. Kilo.
	 */
	readonly prefixMultiplier?: LocaleKey | null;
	/**
	 * The suffix to use for this unit, e.g. Square.
	 */
	readonly prefixDimension?: LocaleKey | null;
}

export interface Unit extends Omit<UnitOptions, 'prefixes'> {
	readonly formulas: Formula;
}

/**
 * The SI base units.
 */
export enum UnitType {
	/**
	 * A scalar unit used to represent the dimensionless quantity.
	 * The SI unit for this is the meter (m).
	 * @see {@link https://en.wikipedia.org/wiki/Length}
	 */
	Length,
	/**
	 * A scalar unit used to represent time.
	 * The SI unit for this is the second (s).
	 * @see {@link https://en.wikipedia.org/wiki/Time}
	 */
	Time,
	/**
	 * A scalar unit used to represent mass.
	 * The SI unit for this is the kilogram (kg).
	 * @see {@link https://en.wikipedia.org/wiki/Mass}
	 */
	Mass,
	/**
	 * A scalar unit used to represent electric current.
	 * The SI unit for this is the ampere (A).
	 * @see {@link https://en.wikipedia.org/wiki/Electric_current}
	 */
	ElectricCurrent,
	/**
	 * A scalar unit used to represent thermodynamic temperature.
	 * The SI unit for this is the kelvin (K).
	 * @see {@link https://en.wikipedia.org/wiki/Thermodynamic_temperature}
	 */
	Temperature,
	/**
	 * A scalar unit used to represent the amount of substance.
	 * The SI unit for this is the mole (mol).
	 * @see {@link https://en.wikipedia.org/wiki/Amount_of_substance}
	 */
	AmountOfSubstance,
	/**
	 * A scalar unit used to represent luminous intensity.
	 * The SI unit for this is the candela (cd).
	 * @see {@link https://en.wikipedia.org/wiki/Luminous_intensity}
	 */
	LuminousIntensity,
	/**
	 * A scalar unit used to represent area in 2D space.
	 * The SI unit for this is the square meter (m²).
	 * @see {@link https://en.wikipedia.org/wiki/Area}
	 */
	Area,
	/**
	 * A scalar unit used to represent volume in 3D space.
	 * The SI unit for this is the cubic meter (m³).
	 * @see {@link https://en.wikipedia.org/wiki/Volume}
	 */
	Volume
}

/**
 * The SI prefixes.
 * @see {@link https://en.wikipedia.org/wiki/Metric_prefix}
 */
export interface Prefix {
	readonly name: LocaleKey;
	readonly symbol: string;
	readonly value: Decimal;
}

export const Prefixes = [
	{ name: 'units:quetta', symbol: 'Q', value: BigDecimal(1e30) },
	{ name: 'units:ronna', symbol: 'R', value: BigDecimal(1e27) },
	{ name: 'units:yotta', symbol: 'Y', value: BigDecimal(1e24) },
	{ name: 'units:zetta', symbol: 'Z', value: BigDecimal(1e21) },
	{ name: 'units:exa', symbol: 'E', value: BigDecimal(1e18) },
	{ name: 'units:peta', symbol: 'P', value: BigDecimal(1e15) },
	{ name: 'units:tera', symbol: 'T', value: BigDecimal(1e12) },
	{ name: 'units:giga', symbol: 'G', value: BigDecimal(1e9) },
	{ name: 'units:mega', symbol: 'M', value: BigDecimal(1e6) },
	{ name: 'units:kilo', symbol: 'k', value: BigDecimal(1e3) },
	{ name: 'units:hecto', symbol: 'h', value: BigDecimal(1e2) },
	{ name: 'units:deca', symbol: 'da', value: BigDecimal(1e1) },
	{ name: 'units:deci', symbol: 'd', value: BigDecimal(1e-1) },
	{ name: 'units:centi', symbol: 'c', value: BigDecimal(1e-2) },
	{ name: 'units:milli', symbol: 'm', value: BigDecimal(1e-3) },
	{ name: 'units:micro', symbol: 'µ', value: BigDecimal(1e-6) },
	{ name: 'units:nano', symbol: 'n', value: BigDecimal(1e-9) },
	{ name: 'units:pico', symbol: 'p', value: BigDecimal(1e-12) },
	{ name: 'units:femto', symbol: 'f', value: BigDecimal(1e-15) },
	{ name: 'units:atto', symbol: 'a', value: BigDecimal(1e-18) },
	{ name: 'units:zepto', symbol: 'z', value: BigDecimal(1e-21) },
	{ name: 'units:yocto', symbol: 'y', value: BigDecimal(1e-24) },
	{ name: 'units:ronto', symbol: 'r', value: BigDecimal(1e-27) },
	{ name: 'units:quecto', symbol: 'q', value: BigDecimal(1e-30) }
] as const satisfies readonly Prefix[];

const d1 = BigDecimal(1);
export const Units = makeUnits(
	// Length units:
	{ name: 'units:astronomicalUnit', symbol: 'AU', value: BigDecimal(149597870700), types: [UnitType.Length] },
	{ name: 'units:feet', symbol: 'ft', value: BigDecimal(0.3048), types: [UnitType.Length] },
	{ name: 'units:inch', symbol: 'in', value: BigDecimal(0.0254), types: [UnitType.Length] },
	{ name: 'units:lightSecond', symbol: 'ls', value: BigDecimal(299792458), types: [UnitType.Length] },
	{ name: 'units:lightYear', symbol: 'ly', value: BigDecimal(9460730472580800n), types: [UnitType.Length] },
	{ name: 'units:meter', symbol: 'm', value: d1, types: [UnitType.Length], prefixes: true },
	{ name: 'units:mile', symbol: 'mi', value: BigDecimal(1609.344), types: [UnitType.Length] },
	{ name: 'units:nauticalMile', symbol: 'nmi', value: BigDecimal(1852), types: [UnitType.Length] },
	{ name: 'units:yard', symbol: 'yd', value: BigDecimal(0.9144), types: [UnitType.Length] },
	{ name: 'units:parsec', symbol: 'pc', value: BigDecimal(30856775814671900n), types: [UnitType.Length] },

	// Mass units:
	{ name: 'units:electronVolt', symbol: 'eV', value: BigDecimal(1.602176634e-19), types: [UnitType.Mass, UnitType.ElectricCurrent] },
	{ name: 'units:grain', symbol: 'gr', value: BigDecimal(6.479891e-5), types: [UnitType.Mass] },
	{ name: 'units:gram', symbol: 'g', value: BigDecimal(0.001), types: [UnitType.Mass], prefixes: true },
	{ name: 'units:ounce', symbol: 'oz', value: BigDecimal(0.028349523125), types: [UnitType.Mass] },
	{ name: 'units:pound', symbol: 'lb', value: BigDecimal(0.45359237), types: [UnitType.Mass] },
	{ name: 'units:quintal', symbol: 'q', value: BigDecimal(100), types: [UnitType.Mass] },
	{ name: 'units:ton', symbol: 't', value: BigDecimal(1016.0469088), types: [UnitType.Mass] },
	{ name: 'units:tonne', symbol: 't', value: BigDecimal(1000), types: [UnitType.Mass] },

	// Time units:
	{ name: 'units:century', symbol: 'century', value: BigDecimal(3155695200000), types: [UnitType.Time] },
	{ name: 'units:day', symbol: 'd', value: BigDecimal(86400), types: [UnitType.Time] },
	{ name: 'units:hour', symbol: 'h', value: BigDecimal(3600), types: [UnitType.Time] },
	{ name: 'units:minute', symbol: 'min', value: BigDecimal(60), types: [UnitType.Time] },
	{ name: 'units:second', symbol: 's', value: d1, types: [UnitType.Time] },
	{ name: 'units:week', symbol: 'wk', value: BigDecimal(604800), types: [UnitType.Time] },
	{ name: 'units:year', symbol: 'yr', value: BigDecimal(31556952000), types: [UnitType.Time] },
	{ name: 'units:millennium', symbol: 'millennium', value: BigDecimal(31556952000000), types: [UnitType.Time] },

	// Temperature units:
	{
		name: 'units:celsius',
		symbol: TemperatureUnit.Celsius,
		value: d1,
		types: [UnitType.Temperature],
		formulas: Formulas[TemperatureUnit.Celsius]
	},
	{
		name: 'units:delisle',
		symbol: TemperatureUnit.Delisle,
		value: d1,
		types: [UnitType.Temperature],
		formulas: Formulas[TemperatureUnit.Delisle]
	},
	{
		name: 'units:fahrenheit',
		symbol: TemperatureUnit.Fahrenheit,
		value: d1,
		types: [UnitType.Temperature],
		formulas: Formulas[TemperatureUnit.Fahrenheit]
	},
	{
		name: 'units:gasMark',
		symbol: TemperatureUnit.GasMark,
		value: d1,
		types: [UnitType.Temperature],
		formulas: Formulas[TemperatureUnit.GasMark]
	},
	{
		name: 'units:kelvin',
		symbol: TemperatureUnit.Kelvin,
		value: d1,
		types: [UnitType.Temperature],
		prefixes: true,
		formulas: Formulas[TemperatureUnit.Kelvin]
	},
	{
		name: 'units:newton',
		symbol: TemperatureUnit.Newton,
		value: d1,
		types: [UnitType.Temperature],
		formulas: Formulas[TemperatureUnit.Newton]
	},
	{
		name: 'units:rankine',
		symbol: TemperatureUnit.Rankine,
		value: d1,
		types: [UnitType.Temperature],
		formulas: Formulas[TemperatureUnit.Rankine]
	},
	{
		name: 'units:reaumur',
		symbol: TemperatureUnit.Reaumur,
		value: d1,
		types: [UnitType.Temperature],
		formulas: Formulas[TemperatureUnit.Reaumur]
	},
	{
		name: 'units:romer',
		symbol: TemperatureUnit.Romer,
		value: d1,
		types: [UnitType.Temperature],
		formulas: Formulas[TemperatureUnit.Romer]
	},

	// Area units (length² units are not included here):
	{ name: 'units:acre', symbol: 'ac', value: BigDecimal(4046.8564224), types: [UnitType.Area] },
	{ name: 'units:are', symbol: 'a', value: BigDecimal(100), types: [UnitType.Area] },
	{ name: 'units:barn', symbol: 'b', value: BigDecimal(1e-28), types: [UnitType.Area] },
	{ name: 'units:hectare', symbol: 'ha', value: BigDecimal(10000), types: [UnitType.Area] },

	// Volume units (length³ units are not included here):
	{ name: 'units:barrel', symbol: 'bbl', value: BigDecimal(119.240471196), types: [UnitType.Volume] },
	{ name: 'units:bushel', symbol: 'bu', value: BigDecimal(36.36872), types: [UnitType.Volume] },
	{ name: 'units:cord', symbol: 'cord', value: BigDecimal(3.624556363776), types: [UnitType.Volume] },
	{ name: 'units:dram', symbol: 'fl dr', value: BigDecimal(0.0036966911953125), types: [UnitType.Volume] },
	{ name: 'units:fluidOunce', symbol: 'fl oz', value: BigDecimal(0.0295735295625), types: [UnitType.Volume] },
	{ name: 'units:gallonImperial', symbol: 'imp gal', value: BigDecimal(4.54609), types: [UnitType.Volume] },
	{ name: 'units:gallonUS', symbol: 'US gal', value: BigDecimal(3.785411784), types: [UnitType.Volume] },
	{ name: 'units:gill', symbol: 'gi', value: BigDecimal(0.11829411825), types: [UnitType.Volume] },
	{ name: 'units:hogshead', symbol: 'hhd', value: BigDecimal(238.480942392), types: [UnitType.Volume] },
	{ name: 'units:liter', symbol: 'L', value: d1, types: [UnitType.Volume], prefixes: true },
	{ name: 'units:minim', symbol: 'minim', value: BigDecimal(0.000061611519921875), types: [UnitType.Volume] },
	{ name: 'units:peck', symbol: 'pk', value: BigDecimal(9.09218), types: [UnitType.Volume] },
	{ name: 'units:pint', symbol: 'pt', value: BigDecimal(0.473176473), types: [UnitType.Volume] },
	{ name: 'units:quart', symbol: 'qt', value: BigDecimal(0.946352946), types: [UnitType.Volume] },
	{ name: 'units:tablespoon', symbol: 'tbsp', value: BigDecimal(0.0147867646875), types: [UnitType.Volume] },
	{ name: 'units:teaspoon', symbol: 'tsp', value: BigDecimal(0.005919388020833333), types: [UnitType.Volume] }
);

function makeUnits(...units: readonly UnitOptions[]): ReadonlyCollection<string, Unit> {
	const collection = new Collection<string, Unit>();
	for (const unit of units) {
		if (unit.prefixes) {
			for (const prefix of Prefixes) {
				const symbol = `${prefix.symbol}${unit.symbol}`;
				collection.set(
					symbol,
					makeUnit({
						...unit,
						prefixMultiplier: prefix.name,
						symbol,
						value: mul(unit.value, prefix.value)
					})
				);
			}
		}
		collection.set(unit.symbol, makeUnit(unit));
	}

	// Add square and cubic units:
	const d1000 = BigDecimal(1000);
	for (const [symbol, unit] of collection) {
		if (unit.types.includes(UnitType.Length)) {
			collection.set(
				`${symbol}²`,
				makeUnit({
					...unit,
					symbol: `${symbol}²`,
					value: pow(unit.value, 2),
					formulas: undefined,
					prefixDimension: 'units:square',
					types: [UnitType.Area]
				})
			);

			collection.set(
				`${symbol}³`,
				makeUnit({
					...unit,
					symbol: `${symbol}³`,
					// Multiply by 1000 to shift the SI unit from m³ to L (1 liter = 1 dm³)
					value: mul(pow(unit.value, 3), d1000),
					formulas: undefined,
					prefixDimension: 'units:cubic',
					types: [UnitType.Volume]
				})
			);
		}
	}

	return collection;
}

function makeUnit(unit: UnitOptions): Unit {
	return {
		name: unit.name,
		symbol: unit.symbol,
		value: unit.value,
		types: unit.types,
		prefixMultiplier: unit.prefixMultiplier ?? null,
		prefixDimension: unit.prefixDimension ?? null,
		formulas: unit.formulas
			? eq(unit.value, d1)
				? unit.formulas
				: { from: (si) => div(unit.formulas!.from(si), unit.value), to: (value) => mul(unit.formulas!.to(value), unit.value) }
			: { from: (si) => div(si, unit.value), to: (value) => mul(value, unit.value) }
	};
}

export function sanitizeUnit(unit: string) {
	return unit.replaceAll(/(º)|\^(\d+)/g, (_, degree, number) => (degree ? '°' : toSuperscript(number)));
}

export function renderUnit(t: LocaleTFunction, unit: Unit) {
	let name: string = t(unit.name);
	if (unit.prefixMultiplier) name = t('units:prefixUnit', { prefix: t(unit.prefixMultiplier), unit: name });
	if (unit.prefixDimension) name = t('units:prefixDimension', { dimension: t(unit.prefixDimension), unit: name });
	return name;
}

export const defaults = [
	'm', // Meter
	'cm', // Centimeter
	'km', // Kilometer
	'mm', // Millimeter
	'dm', // Decimeter
	'dam', // Decameter
	'lb', // Pound
	'kg', // Kilogram
	'US gal', // Gallon
	'L', // Liter
	'ft', // Foot
	'mi', // Mile
	'fl oz', // Fluid Ounce
	'in' // Inch
].map((u) => Units.get(u)!);

const NameMappings = new Collection<LocaleString, Collection<string, Set<string>>>();

function createNameMappings(locale: LocaleString) {
	const collection = new Collection<string, Set<string>>();
	const t = getT(locale);
	for (const unit of Units.values()) {
		const name = renderUnit(t, unit);
		collection.ensure(unit.symbol, () => new Set()).add(name.toLowerCase());
	}
	return collection;
}

const enUSNameMappings = createNameMappings('en-US');
NameMappings.set('en-US', enUSNameMappings);
for (const locale of loadedLocales) {
	if (locale === 'en-US') continue;
	NameMappings.set(locale, createNameMappings(locale));
	const collection = NameMappings.get(locale)!;
	for (const [symbol, names] of enUSNameMappings.entries()) {
		collection.get(symbol)!.add([...names][0]);
	}
}

export function getNameMappings(locale: LocaleString) {
	return NameMappings.get(locale) ?? NameMappings.get('en-US')!;
}

const MaximumLength = 100;

export function searchUnits(id: string, locale: LocaleString): readonly UnitSearchResult[] {
	if (id.length === 0) return defaults.map((value) => ({ score: 1, value }));
	if (id.length > MaximumLength) return [];

	id = sanitizeUnit(id).toLowerCase();
	const entries = [] as UnitSearchResult[];
	for (const [symbol, names] of getNameMappings(locale).entries()) {
		const unit = Units.get(symbol)!;

		let score = 0;
		for (const name of names) {
			score = Math.max(score, getSearchScore(id, symbol, name));
		}
		if (score !== 0) entries.push({ score, value: unit });
	}

	return entries.sort((a, b) => b.score - a.score).slice(0, 25);
}

function getSearchScore(id: string, symbol: string, unitName: string) {
	if ([symbol, unitName].includes(id)) return 1;

	let score = symbol.includes(id) ? id.length / symbol.length : 0;
	if (unitName.includes(id)) score = Math.max(score, id.length / unitName.length);

	return score;
}

export interface UnitSearchResult {
	score: number;
	value: Unit;
}

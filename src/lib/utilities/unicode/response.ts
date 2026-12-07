import { bold, EmbedBuilder, inlineCode, italic } from '@discordjs/builders';
import { chunk, isNullish } from '@sapphire/utilities';
import type { LocaleKey, LocaleTFunction } from '@skyra/http-framework-i18n';
import { ComponentType, type APIEmbed, type APISelectMenuOption, type APIStringSelectComponent } from 'discord-api-types/v10';
import { EmbedColors } from '#lib/common/constants';
import { makeActionRow } from '#lib/utilities/discord-utilities';
import { BidirectionalCategory, Category, Class, getUnicode, type Unicode } from '#lib/utilities/unicode/backend';

export function getUnicodeInformationEmbeds(t: LocaleTFunction, characters: readonly string[]): APIEmbed[] {
	return characters.map((character) => getUnicodeInformationEmbed(t, character));
}

export function getUnicodeInformationEmbed(t: LocaleTFunction, character: string): APIEmbed {
	const id = character.codePointAt(0)!;
	const unicode = getUnicode(id);
	const embed = new EmbedBuilder();
	const lines = [bold(`${inlineCode(character)} — ${id.toString(16).toUpperCase().padStart(4, '0')}`)] as string[];

	if (isNullish(unicode)) {
		embed.setColor(EmbedColors.Error);
		lines.push(t('commands/unicode:unknownCharacter'));
	} else {
		embed.setColor(UnicodeCategoryColorMapper[unicode.category]);
		addUnicodeInformationEmbedDescription(lines, t, unicode);
	}

	return embed.setDescription(lines.join('\n')).toJSON();
}

export function getSelectMenuComponents(t: LocaleTFunction, characters: readonly string[]) {
	const component = getSelectMenuOptions(t, characters);
	return [makeActionRow([component])];
}

export function getSelectMenuOptions(t: LocaleTFunction, characters: readonly string[]): APIStringSelectComponent {
	const pages = chunk(characters, 10);
	const totalPages = pages.length;
	return {
		type: ComponentType.StringSelect,
		custom_id: 'unicode',
		options: pages.map((page, index) => getSelectMenuOption(t, page, index, totalPages))
	};
}

function getSelectMenuOption(t: LocaleTFunction, characters: readonly string[], pageIndex: number, totalPages: number): APISelectMenuOption {
	const prefix = pageIndex === 0 ? '' : '…';
	const suffix = pageIndex + 1 === totalPages ? '' : '…';
	const string = characters.join('');
	return {
		default: pageIndex === 0,
		label: t('commands/unicode:selectMenuOptionLabel', { page: pageIndex + 1, characters: `${prefix}“${string}”${suffix}` }),
		value: `${pageIndex}.${Buffer.from(string, 'utf8').toString('base64')}`
	};
}

function addUnicodeInformationEmbedDescription(output: string[], t: LocaleTFunction, unicode: Unicode) {
	output.push(
		t('commands/unicode:informationBasic', {
			name: unicode.unicodeName || unicode.name,
			category: t(UnicodeCategoryKeyMapper[unicode.category]),
			bidirectionalCategory: t(UnicodeBidirectionalCategoryKeyMapper[unicode.bidirectionalCategory]),
			class:
				unicode.class >= Class.CCC10 && unicode.class <= Class.CCC132
					? Class[unicode.class]
					: t(UnicodeClassKeyMapper[unicode.class as keyof typeof UnicodeClassKeyMapper])
		})
	);

	if (unicode.value) {
		output.push(t('commands/unicode:informationValue', { value: unicode.value }));
	}

	if (unicode.mirrored) {
		output.push(t('commands/unicode:informationMirrored'));
	}

	if (unicode.mapping.base) {
		output.push(t('commands/unicode:informationMappingBase', { value: parseMapping(unicode.mapping.base) }));
	}

	if (unicode.mapping.lowercase) {
		output.push(t('commands/unicode:informationMappingLowercase', { value: parseMapping(unicode.mapping.lowercase) }));
	}

	if (unicode.mapping.uppercase) {
		output.push(t('commands/unicode:informationMappingUppercase', { value: parseMapping(unicode.mapping.uppercase) }));
	}

	if (unicode.comment) {
		output.push(t('commands/unicode:informationComment', { value: unicode.comment }));
	}
}

function parseMapping(mapping: string) {
	return mapping
		.split(' ')
		.map((part) => (part.startsWith('<') ? italic(part) : `${inlineCode(String.fromCodePoint(parseInt(part, 16)))} ${italic(part)}`))
		.join(' + ');
}

export const UnicodeCategoryColorMapper = {
	[Category.Control]: 0x607d8b,
	[Category.Format]: 0x9e9e9e,
	[Category.PrivateUse]: 0x9e9e9e,
	[Category.Surrogate]: 0x795548,
	[Category.LowercaseLetter]: 0x03a9f4,
	[Category.ModifierLetter]: 0x03a9f4,
	[Category.OtherLetter]: 0x03a9f4,
	[Category.TitlecaseLetter]: 0x03a9f4,
	[Category.UppercaseLetter]: 0x03a9f4,
	[Category.SpacingMark]: 0x009688,
	[Category.EnclosingMark]: 0x009688,
	[Category.NonspacingMark]: 0x009688,
	[Category.DecimalNumber]: 0x3f51b5,
	[Category.LetterNumber]: 0x3f51b5,
	[Category.OtherNumber]: 0x3f51b5,
	[Category.ConnectorPunctuation]: 0x4caf50,
	[Category.DashPunctuation]: 0x4caf50,
	[Category.ClosePunctuation]: 0x4caf50,
	[Category.FinalPunctuation]: 0x4caf50,
	[Category.InitialPunctuation]: 0x4caf50,
	[Category.OtherPunctuation]: 0x4caf50,
	[Category.OpenPunctuation]: 0x4caf50,
	[Category.CurrencySymbol]: 0xffeb3b,
	[Category.ModifierSymbol]: 0xffeb3b,
	[Category.MathSymbol]: 0xffeb3b,
	[Category.OtherSymbol]: 0xffeb3b,
	[Category.LineSeparator]: 0xff9800,
	[Category.ParagraphSeparator]: 0xff9800,
	[Category.SpaceSeparator]: 0xff9800
} satisfies Record<Category, number>;

export const UnicodeCategoryKeyMapper = {
	[Category.Control]: 'commands/unicode:categoryControl',
	[Category.Format]: 'commands/unicode:categoryFormat',
	[Category.PrivateUse]: 'commands/unicode:categoryPrivateUse',
	[Category.Surrogate]: 'commands/unicode:categorySurrogate',
	[Category.LowercaseLetter]: 'commands/unicode:categoryLowercaseLetter',
	[Category.ModifierLetter]: 'commands/unicode:categoryModifierLetter',
	[Category.OtherLetter]: 'commands/unicode:categoryOtherLetter',
	[Category.TitlecaseLetter]: 'commands/unicode:categoryTitlecaseLetter',
	[Category.UppercaseLetter]: 'commands/unicode:categoryUppercaseLetter',
	[Category.SpacingMark]: 'commands/unicode:categorySpacingMark',
	[Category.EnclosingMark]: 'commands/unicode:categoryEnclosingMark',
	[Category.NonspacingMark]: 'commands/unicode:categoryNonspacingMark',
	[Category.DecimalNumber]: 'commands/unicode:categoryDecimalNumber',
	[Category.LetterNumber]: 'commands/unicode:categoryLetterNumber',
	[Category.OtherNumber]: 'commands/unicode:categoryOtherNumber',
	[Category.ConnectorPunctuation]: 'commands/unicode:categoryConnectorPunctuation',
	[Category.DashPunctuation]: 'commands/unicode:categoryDashPunctuation',
	[Category.ClosePunctuation]: 'commands/unicode:categoryClosePunctuation',
	[Category.FinalPunctuation]: 'commands/unicode:categoryFinalPunctuation',
	[Category.InitialPunctuation]: 'commands/unicode:categoryInitialPunctuation',
	[Category.OtherPunctuation]: 'commands/unicode:categoryOtherPunctuation',
	[Category.OpenPunctuation]: 'commands/unicode:categoryOpenPunctuation',
	[Category.CurrencySymbol]: 'commands/unicode:categoryCurrencySymbol',
	[Category.ModifierSymbol]: 'commands/unicode:categoryModifierSymbol',
	[Category.MathSymbol]: 'commands/unicode:categoryMathSymbol',
	[Category.OtherSymbol]: 'commands/unicode:categoryOtherSymbol',
	[Category.LineSeparator]: 'commands/unicode:categoryLineSeparator',
	[Category.ParagraphSeparator]: 'commands/unicode:categoryParagraphSeparator',
	[Category.SpaceSeparator]: 'commands/unicode:categorySpaceSeparator'
} satisfies Record<Category, LocaleKey>;

export const UnicodeBidirectionalCategoryKeyMapper = {
	[BidirectionalCategory.ArabicLetter]: 'commands/unicode:categoryBidirectionalArabicLetter',
	[BidirectionalCategory.ArabicNumber]: 'commands/unicode:categoryBidirectionalArabicNumber',
	[BidirectionalCategory.ParagraphSeparator]: 'commands/unicode:categoryBidirectionalParagraphSeparator',
	[BidirectionalCategory.BoundaryNeutral]: 'commands/unicode:categoryBidirectionalBoundaryNeutral',
	[BidirectionalCategory.CommonSeparator]: 'commands/unicode:categoryBidirectionalCommonSeparator',
	[BidirectionalCategory.EuropeanNumber]: 'commands/unicode:categoryBidirectionalEuropeanNumber',
	[BidirectionalCategory.EuropeanSeparator]: 'commands/unicode:categoryBidirectionalEuropeanSeparator',
	[BidirectionalCategory.EuropeanTerminator]: 'commands/unicode:categoryBidirectionalEuropeanTerminator',
	[BidirectionalCategory.FirstStrongIsolate]: 'commands/unicode:categoryBidirectionalFirstStrongIsolate',
	[BidirectionalCategory.LeftToRight]: 'commands/unicode:categoryBidirectionalLeftToRight',
	[BidirectionalCategory.LeftToRightEmbedding]: 'commands/unicode:categoryBidirectionalLeftToRightEmbedding',
	[BidirectionalCategory.LeftToRightIsolate]: 'commands/unicode:categoryBidirectionalLeftToRightIsolate',
	[BidirectionalCategory.LeftToRightOverride]: 'commands/unicode:categoryBidirectionalLeftToRightOverride',
	[BidirectionalCategory.NonSpacingMark]: 'commands/unicode:categoryBidirectionalNonSpacingMark',
	[BidirectionalCategory.OtherNeutral]: 'commands/unicode:categoryBidirectionalOtherNeutral',
	[BidirectionalCategory.PopDirectionalFormat]: 'commands/unicode:categoryBidirectionalPopDirectionalFormat',
	[BidirectionalCategory.PopDirectionalIsolate]: 'commands/unicode:categoryBidirectionalPopDirectionalIsolate',
	[BidirectionalCategory.RightToLeft]: 'commands/unicode:categoryBidirectionalRightToLeft',
	[BidirectionalCategory.RightToLeftEmbedding]: 'commands/unicode:categoryBidirectionalRightToLeftEmbedding',
	[BidirectionalCategory.RightToLeftIsolate]: 'commands/unicode:categoryBidirectionalRightToLeftIsolate',
	[BidirectionalCategory.RightToLeftOverride]: 'commands/unicode:categoryBidirectionalRightToLeftOverride',
	[BidirectionalCategory.SegmentSeparator]: 'commands/unicode:categoryBidirectionalSegmentSeparator',
	[BidirectionalCategory.WhiteSpace]: 'commands/unicode:categoryBidirectionalWhiteSpace'
} satisfies Record<BidirectionalCategory, LocaleKey>;

export const UnicodeClassKeyMapper = {
	[Class.NotReordered]: 'commands/unicode:classNotReordered',
	[Class.Overlay]: 'commands/unicode:classOverlay',
	[Class.Unnamed]: 'commands/unicode:classUnnamed',
	[Class.Nukta]: 'commands/unicode:classNukta',
	[Class.KanaVoicing]: 'commands/unicode:classKanaVoicing',
	[Class.Virama]: 'commands/unicode:classVirama',
	[Class.AttachedBelow]: 'commands/unicode:classAttachedBelow',
	[Class.AttachedAbove]: 'commands/unicode:classAttachedAbove',
	[Class.AttachedAboveRight]: 'commands/unicode:classAttachedAboveRight',
	[Class.BelowLeft]: 'commands/unicode:classBelowLeft',
	[Class.Below]: 'commands/unicode:classBelow',
	[Class.BelowRight]: 'commands/unicode:classBelowRight',
	[Class.Left]: 'commands/unicode:classLeft',
	[Class.Right]: 'commands/unicode:classRight',
	[Class.AboveLeft]: 'commands/unicode:classAboveLeft',
	[Class.Above]: 'commands/unicode:classAbove',
	[Class.AboveRight]: 'commands/unicode:classAboveRight',
	[Class.DoubleBelow]: 'commands/unicode:classDoubleBelow',
	[Class.DoubleAbove]: 'commands/unicode:classDoubleAbove',
	[Class.IotaSubscript]: 'commands/unicode:classIotaSubscript'
} satisfies Partial<Record<Class, LocaleKey>>;

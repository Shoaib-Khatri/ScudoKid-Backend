import { Locale } from './index';

const dictionary: Record<string, Record<string, string>> = {
    success: {
        en: 'Operation successful',
        ur: 'کامیابی',
    },
};

export const translateMessage = (messageKey: string, lang?: Locale): string => {
    if (lang && dictionary[messageKey]?.[lang]) {
        return dictionary[messageKey][lang];
    }
    return messageKey;
};

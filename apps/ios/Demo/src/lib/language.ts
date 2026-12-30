import schema from "../../content/.mica/schema.json";

/** The first language of the demo: the one of the app when somebody started it. The model reads it. */
Object.assign(globalThis, { demoLanguage: schema.defaultLocale });

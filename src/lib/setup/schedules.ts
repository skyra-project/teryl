import { container } from '@skyra/http-framework';
import { ScheduleHandlerStore } from '#lib/structures/ScheduleHandlerStore';

container.stores.register(new ScheduleHandlerStore());

declare module '@sapphire/pieces' {
	interface StoreRegistryEntries {
		'schedule-handlers': ScheduleHandlerStore;
	}
}

import { serve } from '../../../libs/shared-rest/src';
import { AppModule } from './app/app.module';

void serve(AppModule, 'Readme Posts', 3002);


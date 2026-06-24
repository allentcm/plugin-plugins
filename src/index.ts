import PluginsIndex from './commands/plugins/index.js'
import PluginsInspect from './commands/plugins/inspect.js'
import PluginsInstall from './commands/plugins/install.js'
import PluginsLink from './commands/plugins/link.js'
import PluginsReset from './commands/plugins/reset.js'
import PluginsUninstall from './commands/plugins/uninstall.js'
import PluginsUpdate from './commands/plugins/update.js'
import RecipeCreate from './commands/recipe/create.js'
import RecipeExport from './commands/recipe/export.js'
import RecipeImport from './commands/recipe/import.js'
import RecipeIndex from './commands/recipe/index.js'
import RecipeRemove from './commands/recipe/remove.js'
import RecipeRun from './commands/recipe/run.js'
import RecipeShow from './commands/recipe/show.js'
import RecipeValidate from './commands/recipe/validate.js'
import {update} from './hooks/update.js'

export const commands = {
  plugins: PluginsIndex,
  'plugins:inspect': PluginsInspect,
  'plugins:install': PluginsInstall,
  'plugins:link': PluginsLink,
  'plugins:reset': PluginsReset,
  'plugins:uninstall': PluginsUninstall,
  'plugins:update': PluginsUpdate,
  recipe: RecipeIndex,
  'recipe:create': RecipeCreate,
  'recipe:export': RecipeExport,
  'recipe:import': RecipeImport,
  'recipe:remove': RecipeRemove,
  'recipe:run': RecipeRun,
  'recipe:show': RecipeShow,
  'recipe:validate': RecipeValidate,
}

export const hooks = {
  update,
}

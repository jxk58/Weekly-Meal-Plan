import {migrateDatabase} from './db'

const globalSetup = async () => {
  await migrateDatabase()
}

export default globalSetup

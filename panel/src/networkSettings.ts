import { computed, defineComponent, ref, shallowRef, watch } from 'vue'
import { connection, networkErrors, portError, previewNetwork, requestNetwork, type NetworkSettings } from './network'
import template from './network.html?raw'
import './network.css'

export default defineComponent({
  template,
  props: { preview: Boolean },
  setup(props) {
    const request = props.preview ? previewNetwork() : requestNetwork
    const active = shallowRef<NetworkSettings | null>(null)
    const port = ref('')
    const lan = ref(false)
    const address = ref('')
    const pending = ref(false)
    const error = ref('')
    const saved = ref(false)
    const invalidPort = computed(()=>portError(port.value))
    const addresses = computed(()=>active.value?.addresses ?? [])
    const draft = computed(()=>connection(port.value, lan.value, address.value, addresses.value))
    const changed = computed(()=>active.value && (String(active.value.port) !== port.value ||
      active.value.lan !== lan.value || lan.value && active.value.address !== address.value))
    const localHost = props.preview ? '127.0.0.1' : location.hostname
    watch([port,lan,address], ()=>{ saved.value = false; error.value = '' }, {flush:'sync'})

    async function sync(apply: boolean) {
      if (pending.value || apply && (!draft.value || !changed.value)) return
      pending.value = true
      error.value = ''
      saved.value = false
      try {
        const settings = await request(apply ? draft.value! : undefined)
        const previousPort = active.value?.port
        active.value = settings
        port.value = String(settings.port)
        lan.value = settings.lan
        address.value = settings.lan ? settings.address : settings.addresses.length === 1 ? settings.addresses[0] : ''
        saved.value = apply
        if (apply && !props.preview && previousPort !== settings.port) {
          location.replace('http://' + localHost + ':' + settings.port + '/')
        }
      } catch (e) {
        const key = e instanceof Error && Object.hasOwn(networkErrors,e.message)
          ? e.message as keyof typeof networkErrors : 'offline'
        error.value = networkErrors[key]
      } finally {
        pending.value = false
      }
    }

    return { active, port, lan, address, addresses, invalidPort, draft, pending, error, saved, changed, localHost, sync }
  }
})

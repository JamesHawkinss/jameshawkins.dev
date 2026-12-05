---
title: Cilium's egress gateway and pods that come back too fast
description: Fixing stale egress gateway endpoints when a pod is recreated with the same name
---

Cilium's egress gateway sends selected pods' traffic out of the cluster through a fixed IP. On large Kubernetes clusters, with thousands of pods coming and going, the egress gateway on some nodes can keep hold of pods that no longer exist. Those orphaned entries stay put until the Cilium agent restarts, and any pod that relies on the egress gateway and lands on one sees its internet traffic break: connections fail intermittently, or egress to the internet stops altogether.

## What was going on

The egress gateway manager in the Cilium agent keeps its own table of endpoints, keyed by each CiliumEndpoint's UID. It fills that table from a stream of upsert and delete events.

Those events are keyed by namespace/name. When a pod is deleted and recreated under the same name (a StatefulSet pod, for example) before the agent gets round to processing that key, the event layer folds both changes into a single upsert for the new UID. The delete for the old UID never arrives.

The manager adds the new endpoint and keeps the old one. The old pod's IP stays in the egress gateway policy map with nothing left to remove it. A pod that later uses that IP and needs the egress gateway inherits the orphaned entry, which is where the intermittent failures and total loss of internet egress come from.

## The fix

The patch to `pkg/egressgateway/manager.go` has two parts.

**A name index.** The manager now records which UID it holds for each namespace/name. When an upsert arrives with a new UID for a name it already knows, it evicts the old UID first:

```go
func (manager *Manager) evictReplacedEndpoint(logger *logrus.Entry, endpoint *k8sTypes.CiliumEndpoint) {
	key := resource.NewKey(endpoint)
	oldID, ok := manager.epUIDsByName[key]
	if !ok || oldID == endpoint.UID {
		return
	}

	delete(manager.epDataStore, oldID)
	delete(manager.epUIDsByName, key)
	// ...trigger a reconciliation
}
```

The eviction runs before any early return in `addEndpoint`, so a replacement that's missing its identity still clears out the old entry. A late delete for the old UID only clears the index if the index still points at that UID, so it can't unindex the replacement.

**A periodic resync.** Every five minutes the manager compares its table against the CiliumEndpoint store and drops any UID the store no longer has. A new agent flag, `--egress-gateway-endpoint-resync-interval`, sets the interval, and 0 turns it off.

The name index fixes the race itself. The resync cleans up after any other delete that goes missing, so a stale endpoint can't outlive the next tick.

Both parts come with tests that recreate the race: delete and recreate an endpoint under the same name, deliver only the upsert, and check the old UID is gone.

